//! `GET project-files` (ranked search) and `GET project-files/tree` (one
//! directory at a time) over a cached, git-aware listing of the project.

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::State;
use axum::http::{StatusCode, Uri};
use axum::response::Response;
use serde::Serialize;
use tokio::sync::watch;

use crate::FilesState;
use crate::fsx::{blocking, locale_compare, realpath};
use crate::git::{CHECK_IGNORE_TIMEOUT, TIMEOUT, run_git_nul_entries, run_git_stdin_with_timeout};
use crate::http::{Failure, error, is_js_whitespace, js_number, json, query_param};
use crate::paths::native;

pub const MAX_FILES: usize = 20_000;
const CACHE_TTL: Duration = Duration::from_secs(30);
const IGNORED_DIRECTORIES: &[&str] = &[
    ".git",
    ".next",
    ".nuxt",
    ".output",
    ".turbo",
    ".vercel",
    "build",
    "coverage",
    "dist",
    "node_modules",
    "target",
];

/// Listings by canonical project root, each kept for 30 s.
type Listing = Arc<Vec<String>>;
type InFlightListing = (u64, watch::Receiver<Option<Listing>>);

struct CachedListing {
    version: u64,
    expires_at: Instant,
    files: Listing,
}

#[derive(Default)]
pub struct ListingCache {
    entries: Mutex<HashMap<String, CachedListing>>,
    /// One background load per cache key at a time, so concurrent requests and
    /// subsequent keystrokes join the running load instead of killing and
    /// restarting `git ls-files`.
    in_flight: Mutex<HashMap<String, InFlightListing>>,
    next_id: AtomicU64,
}

struct InFlightGuard {
    cache: Arc<ListingCache>,
    key: String,
    id: u64,
}

impl Drop for InFlightGuard {
    fn drop(&mut self) {
        self.cache.finish_load(&self.key, self.id);
    }
}

fn locked<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl ListingCache {
    fn get(&self, root: &str) -> Option<Listing> {
        locked(&self.entries)
            .get(root)
            .filter(|entry| entry.expires_at > Instant::now())
            .map(|entry| Arc::clone(&entry.files))
    }

    fn set(&self, root: &str, version: u64, files: Listing) {
        let now = Instant::now();
        let mut entries = locked(&self.entries);
        entries.retain(|_, entry| entry.expires_at > now);
        if entries
            .get(root)
            .is_some_and(|existing| existing.version > version)
        {
            return;
        }
        entries.insert(
            root.to_owned(),
            CachedListing {
                version,
                expires_at: now + CACHE_TTL,
                files,
            },
        );
    }

    fn finish_load(&self, key: &str, id: u64) {
        let mut in_flight = locked(&self.in_flight);
        if in_flight
            .get(key)
            .is_some_and(|(current_id, _)| *current_id == id)
        {
            in_flight.remove(key);
        }
    }
}

fn sort_paths(files: &mut [String]) {
    files.sort_by(|a, b| locale_compare(a, b));
}

fn has_git_marker(root: &str) -> bool {
    if std::env::var_os("GIT_DIR").is_some() {
        return true;
    }
    Path::new(root)
        .ancestors()
        .any(|dir| dir.join(".git").exists())
}

async fn list_git_files(root: &str) -> Option<Vec<String>> {
    let args = [
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "-z",
        "--",
        ".",
    ];
    let mut files = run_git_nul_entries(root, &args, MAX_FILES, TIMEOUT)
        .await
        .ok()?;
    blocking(move || {
        sort_paths(&mut files);
        files
    })
    .await
}

/// Bounded walk for projects outside git: skips symlinks and build output.
fn walk_files(root: &str, include_ignored: bool) -> Vec<String> {
    let mut files = Vec::new();
    let mut pending = vec![String::new()];
    'walk: while let Some(relative) = pending.pop() {
        let directory = if relative.is_empty() {
            root.to_owned()
        } else {
            native::resolve(&[root, &relative])
        };
        let Ok(entries) = std::fs::read_dir(&directory) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            let Ok(name) = entry.file_name().into_string() else {
                continue;
            };
            if name == ".git" || kind.is_symlink() {
                continue;
            }
            let path = if relative.is_empty() {
                name.clone()
            } else {
                format!("{relative}/{name}")
            };
            if kind.is_dir() {
                if include_ignored || !IGNORED_DIRECTORIES.contains(&name.as_str()) {
                    pending.push(path);
                }
                continue;
            }
            if !kind.is_file() {
                continue;
            }
            files.push(path);
            if files.len() >= MAX_FILES {
                break 'walk;
            }
        }
    }
    sort_paths(&mut files);
    files
}

/// Every project file, relative with `/` separators, sorted.
pub async fn list_project_files(
    cache: &Arc<ListingCache>,
    root: &str,
    skip_cache: bool,
) -> Arc<Vec<String>> {
    list_project_files_mode(cache, root, skip_cache, false).await
}

async fn list_project_files_mode(
    cache: &Arc<ListingCache>,
    root: &str,
    skip_cache: bool,
    include_ignored: bool,
) -> Arc<Vec<String>> {
    let key = format!("{root}\0{include_ignored}");
    if !skip_cache && let Some(files) = cache.get(&key) {
        return files;
    }

    let (load_id, mut rx) = {
        let mut in_flight = locked(&cache.in_flight);
        if !skip_cache && let Some(files) = cache.get(&key) {
            return files;
        }
        if !skip_cache && let Some((existing_id, existing)) = in_flight.get(&key) {
            (*existing_id, existing.clone())
        } else {
            let id = cache.next_id.fetch_add(1, Ordering::Relaxed) + 1;
            let (tx, rx) = watch::channel(None);
            in_flight.insert(key.clone(), (id, rx.clone()));
            let cache_for_task = Arc::clone(cache);
            let root = root.to_owned();
            let key_for_task = key.clone();
            tokio::spawn(async move {
                let _guard = InFlightGuard {
                    cache: Arc::clone(&cache_for_task),
                    key: key_for_task.clone(),
                    id,
                };
                let files = match if include_ignored {
                    None
                } else {
                    list_git_files(&root).await
                } {
                    Some(files) => files,
                    None => {
                        let root_for_walk = root.clone();
                        blocking(move || walk_files(&root_for_walk, include_ignored))
                            .await
                            .unwrap_or_default()
                    }
                };
                let files = Arc::new(files);
                cache_for_task.set(&key_for_task, id, Arc::clone(&files));
                drop(_guard);
                let _ = tx.send(Some(files));
            });
            (id, rx)
        }
    };

    if rx.wait_for(Option::is_some).await.is_ok()
        && let Some(files) = rx.borrow().clone()
    {
        return files;
    }
    cache.finish_load(&key, load_id);
    Arc::new(Vec::new())
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct TreeEntry {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: &'static str,
}

struct Children {
    directories: Vec<String>,
    files: Vec<String>,
}

/// Names in first-seen order without repeats, like iterating a JS `Set`.
#[derive(Default)]
struct OrderedNames<'a> {
    seen: HashSet<&'a str>,
    names: Vec<&'a str>,
}

impl<'a> OrderedNames<'a> {
    fn insert(&mut self, name: &'a str) {
        if self.seen.insert(name) {
            self.names.push(name);
        }
    }
}

/// Names one level below `prefix`, each group sorted. Names that collate as
/// equal (`é` and `e\u{301}`) keep listing order, as the stable JS sort does.
fn direct_children(files: &[String], prefix: &str) -> Children {
    let mut directories = OrderedNames::default();
    let mut plain_files = OrderedNames::default();
    for file in files {
        let Some(rest) = file.strip_prefix(prefix) else {
            continue;
        };
        match rest.split_once('/') {
            None => plain_files.insert(rest),
            Some((directory, _)) => directories.insert(directory),
        }
    }
    let sorted = |names: OrderedNames| {
        let mut names: Vec<String> = names.names.into_iter().map(str::to_owned).collect();
        sort_paths(&mut names);
        names
    };
    Children {
        directories: sorted(directories),
        files: sorted(plain_files),
    }
}

fn compact_chain(files: &[String], prefix: &str, name: &str) -> String {
    let mut chain = name.to_owned();
    loop {
        let children = direct_children(files, &format!("{prefix}{chain}/"));
        if !children.files.is_empty() || children.directories.len() != 1 {
            return chain;
        }
        chain = format!("{chain}/{}", children.directories[0]);
    }
}

/// Direct children of `directory` (project-relative, `""` for the root):
/// directories first, and a directory whose only child is another directory
/// is reported as one entry named with the whole chain (`src/components/ui`).
pub fn list_directory_entries(files: &[String], directory: &str) -> Vec<TreeEntry> {
    let trimmed = directory.trim_end_matches('/');
    let prefix = if trimmed.is_empty() {
        String::new()
    } else {
        format!("{trimmed}/")
    };
    let children = direct_children(files, &prefix);
    let directories = children.directories.iter().map(|name| TreeEntry {
        name: compact_chain(files, &prefix, name),
        kind: "directory",
    });
    let plain = children
        .files
        .into_iter()
        .map(|name| TreeEntry { name, kind: "file" });
    directories.chain(plain).collect()
}

fn match_score(lower_path: &str, basename: &str, normalized: &str) -> u8 {
    if basename == normalized || basename.starts_with(&format!("{normalized}.")) {
        0
    } else if basename.starts_with(normalized) {
        1
    } else if lower_path.starts_with(normalized) {
        2
    } else if basename.contains(normalized) {
        3
    } else {
        4
    }
}

pub struct Ranked {
    /// The highest-ranked matches, capped at `limit`.
    pub files: Vec<String>,
    /// How many files matched before `limit` was applied.
    pub total_matches: usize,
}

/// Rank by basename match, then depth, then length (in UTF-16 units, as JS
/// measures it). The sort is stable, so ties keep listing order.
pub fn rank_project_files(files: &[String], query: &str, limit: usize) -> Ranked {
    let normalized = query.trim_matches(is_js_whitespace).to_lowercase();
    if normalized.is_empty() {
        return Ranked {
            files: files.iter().take(limit).cloned().collect(),
            total_matches: files.len(),
        };
    }
    let terms: Vec<&str> = normalized
        .split(is_js_whitespace)
        .filter(|term| !term.is_empty())
        .collect();

    let mut matches: Vec<(u8, usize, usize, &String)> = files
        .iter()
        .filter_map(|path| {
            let lower = path.to_lowercase();
            if !terms.iter().all(|term| lower.contains(term)) {
                return None;
            }
            let basename = lower.rsplit('/').next().unwrap_or(&lower);
            let score = match_score(&lower, basename, &normalized);
            Some((
                score,
                path.split('/').count(),
                path.encode_utf16().count(),
                path,
            ))
        })
        .collect();
    matches.sort_by_key(|(score, depth, length, _)| (*score, *depth, *length));

    Ranked {
        total_matches: matches.len(),
        files: matches
            .into_iter()
            .take(limit)
            .map(|(.., path)| path.clone())
            .collect(),
    }
}

/// The canonical project root for `cwd`, or the error response.
async fn resolve_project_root(cwd: &str) -> Result<String, Failure> {
    if !native::is_absolute(cwd) {
        return Err(Failure(400, "cwd must be an absolute path"));
    }
    let resolved = native::resolve(&[cwd]);
    let not_found = Failure(404, "Project directory not found");
    blocking(move || match std::fs::metadata(&resolved) {
        Ok(info) if !info.is_dir() => Err(Failure(400, "cwd must be a directory")),
        Ok(_) => realpath(&resolved).map_err(|_| not_found),
        Err(_) => Err(not_found),
    })
    .await
    .unwrap_or(Err(not_found))
}

/// `Math.min(Math.max(Number(limit) || 30, 1), 100)`, truncated as `slice` does.
fn result_limit(text: Option<&str>) -> usize {
    let requested = js_number(text.unwrap_or_default());
    let requested = if requested.is_nan() || requested == 0.0 {
        30.0
    } else {
        requested
    };
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let limit = requested.clamp(1.0, 100.0) as usize;
    limit
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ListResponse {
    files: Vec<String>,
    total_matches: usize,
    scan_limited: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TreeResponse {
    entries: Vec<TreeEntry>,
    scan_limited: bool,
}

pub async fn list(State(state): State<FilesState>, uri: Uri) -> Response {
    let query = uri.query();
    let search = query_param(query, "q").unwrap_or_default();
    let limit = result_limit(query_param(query, "limit").as_deref());
    let skip_cache = query_param(query, "refresh").as_deref() == Some("1");

    let root = match resolve_project_root(&query_param(query, "cwd").unwrap_or_default()).await {
        Ok(root) => root,
        Err(failure) => return failure.respond(),
    };
    let include_ignored = query_param(query, "includeIgnored").as_deref() == Some("1");
    let files = list_project_files_mode(&state.listing, &root, skip_cache, include_ignored).await;
    let ranked = rank_project_files(&files, &search, limit);
    json(
        StatusCode::OK,
        &ListResponse {
            files: ranked.files,
            total_matches: ranked.total_matches,
            scan_limited: files.len() >= MAX_FILES,
        },
    )
}

/// Read exactly one directory, including empty folders, without walking its children.
async fn read_directory(
    root: String,
    directory: String,
    include_ignored: bool,
) -> Result<Vec<TreeEntry>, Failure> {
    let candidate = native::resolve(&[&root, &directory]);
    let root_for_read = root.clone();
    let (children, in_git_repo) = blocking(move || {
        let absolute = realpath(&candidate).map_err(|_| Failure(404, "Directory not found"))?;
        if native::relative_inside(&root_for_read, &absolute).is_none() {
            return Err(Failure(403, "Directory is outside the project"));
        }
        let entries =
            std::fs::read_dir(&absolute).map_err(|_| Failure(400, "Unable to read directory"))?;
        let children: Vec<TreeEntry> = entries
            .flatten()
            .filter_map(|entry| {
                let kind = entry.file_type().ok()?;
                let name = entry.file_name().into_string().ok()?;
                if name == ".git" || (!kind.is_dir() && !kind.is_file()) {
                    return None;
                }
                Some(TreeEntry {
                    name,
                    kind: if kind.is_dir() { "directory" } else { "file" },
                })
            })
            .collect();
        let in_git_repo =
            !include_ignored && !children.is_empty() && has_git_marker(&root_for_read);
        Ok((children, in_git_repo))
    })
    .await
    .ok_or(Failure(500, "Unable to list directory"))??;
    let paths: Vec<String> = children
        .iter()
        .map(|entry| {
            let prefix = if directory.is_empty() {
                String::new()
            } else {
                format!("{directory}/")
            };
            format!(
                "{prefix}{}{}",
                entry.name,
                if entry.kind == "directory" { "/" } else { "" }
            )
        })
        .collect();
    let ignored = if include_ignored || paths.is_empty() {
        Some(HashSet::new())
    } else if !in_git_repo {
        None
    } else {
        let input = format!("{}\0", paths.join("\0"));
        run_git_stdin_with_timeout(
            &root,
            &["check-ignore", "--stdin", "-z"],
            input.as_bytes(),
            CHECK_IGNORE_TIMEOUT,
        )
        .await
        .ok()
        .map(|output| {
            output
                .split('\0')
                .filter(|path| !path.is_empty())
                .map(str::to_owned)
                .collect::<HashSet<String>>()
        })
    };
    let mut entries: Vec<TreeEntry> = children
        .into_iter()
        .zip(paths)
        .filter_map(|(entry, path)| {
            let hidden = match &ignored {
                Some(ignored) => ignored.contains(&path),
                None => {
                    entry.kind == "directory" && IGNORED_DIRECTORIES.contains(&entry.name.as_str())
                }
            };
            if hidden { None } else { Some(entry) }
        })
        .collect();
    if entries.len() > 128 {
        entries = blocking(move || {
            entries.sort_by(|a, b| {
                a.kind
                    .cmp(b.kind)
                    .then_with(|| locale_compare(&a.name, &b.name))
            });
            entries
        })
        .await
        .ok_or(Failure(500, "Unable to list directory"))?;
    } else {
        entries.sort_by(|a, b| {
            a.kind
                .cmp(b.kind)
                .then_with(|| locale_compare(&a.name, &b.name))
        });
    }
    Ok(entries)
}

pub async fn tree(State(_state): State<FilesState>, uri: Uri) -> Response {
    let query = uri.query();
    let directory = query_param(query, "dir").unwrap_or_default();
    let directory = directory.trim_end_matches('/');
    if native::is_absolute(directory)
        || directory.contains('\0')
        || directory.split(['/', '\\']).any(|segment| segment == "..")
    {
        return error(400, "dir must stay inside the project");
    }
    let root = match resolve_project_root(&query_param(query, "cwd").unwrap_or_default()).await {
        Ok(root) => root,
        Err(failure) => return failure.respond(),
    };
    let include_ignored = query_param(query, "includeIgnored").as_deref() == Some("1");
    match read_directory(root, directory.to_owned(), include_ignored).await {
        Ok(entries) => json(
            StatusCode::OK,
            &TreeResponse {
                entries,
                scan_limited: false,
            },
        ),
        Err(failure) => failure.respond(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn owned(files: &[&str]) -> Vec<String> {
        files.iter().map(|file| (*file).to_owned()).collect()
    }

    #[test]
    fn the_listing_cache_drops_expired_roots_when_it_stores_one() {
        let cache = ListingCache::default();
        let expired = Instant::now()
            .checked_sub(Duration::from_secs(1))
            .expect("monotonic clock past one second");
        locked(&cache.entries).insert(
            "/gone".to_owned(),
            CachedListing {
                version: 1,
                expires_at: expired,
                files: Arc::new(owned(&["a"])),
            },
        );

        cache.set("/kept", 2, Arc::new(owned(&["b"])));

        let entries = locked(&cache.entries);
        assert_eq!(entries.len(), 1);
        assert!(entries.contains_key("/kept"));
    }

    #[test]
    fn older_listing_versions_do_not_overwrite_a_newer_refresh() {
        let cache = ListingCache::default();
        cache.set("/repo", 2, Arc::new(owned(&["fresh.ts"])));
        cache.set("/repo", 1, Arc::new(owned(&["stale.ts"])));

        assert_eq!(*cache.get("/repo").unwrap(), owned(&["fresh.ts"]));
    }

    #[test]
    fn git_marker_detects_directories_and_worktree_git_files() {
        let plain = tempfile::TempDir::new().unwrap();
        assert!(!has_git_marker(plain.path().to_str().unwrap()));

        let worktree = tempfile::TempDir::new().unwrap();
        std::fs::write(
            worktree.path().join(".git"),
            "gitdir: /repo/.git/worktrees/wt\n",
        )
        .unwrap();
        let nested = worktree.path().join("src/nested");
        std::fs::create_dir_all(&nested).unwrap();
        assert!(has_git_marker(nested.to_str().unwrap()));
    }

    #[tokio::test]
    async fn concurrent_cold_listings_share_one_load() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::write(dir.path().join("one.txt"), "1").unwrap();
        let root = dir.path().to_str().unwrap().to_owned();
        let cache = Arc::new(ListingCache::default());

        let (first, second) = tokio::join!(
            list_project_files(&cache, &root, false),
            list_project_files(&cache, &root, false)
        );

        assert!(Arc::ptr_eq(&first, &second));
        assert_eq!(*first, owned(&["one.txt"]));
        assert!(locked(&cache.in_flight).is_empty());
    }

    fn entry(name: &str, kind: &'static str) -> TreeEntry {
        TreeEntry {
            name: name.to_owned(),
            kind,
        }
    }

    #[test]
    fn ranking_prefers_basename_prefixes_and_counts_every_match() {
        let files = owned(&[
            "src/components/Button.tsx",
            "src/components/Button.test.tsx",
            "src/lib/button-utils.ts",
            "README.md",
        ]);
        let ranked = rank_project_files(&files, "button", 2);
        assert_eq!(
            ranked.files,
            [
                "src/components/Button.tsx",
                "src/components/Button.test.tsx"
            ]
        );
        assert_eq!(ranked.total_matches, 3);
        assert_eq!(rank_project_files(&files, "button", 10).total_matches, 3);
        assert_eq!(
            rank_project_files(&files, "src utils", 10).files,
            ["src/lib/button-utils.ts"]
        );
        assert_eq!(rank_project_files(&files, "", 2).total_matches, 4);
        assert_eq!(rank_project_files(&files, "", 2).files.len(), 2);
        assert_eq!(
            rank_project_files(&files, "nothing-matches", 10).total_matches,
            0
        );
    }

    #[test]
    fn tree_lists_directories_first_and_compacts_chains() {
        let files = owned(&[
            "src/components/Button.tsx",
            "src/components/ui/dialog.tsx",
            "src/index.ts",
            "README.md",
            ".gitignore",
        ]);
        assert_eq!(
            list_directory_entries(&files, ""),
            [
                entry("src", "directory"),
                entry(".gitignore", "file"),
                entry("README.md", "file")
            ]
        );
        assert_eq!(
            list_directory_entries(&files, "src/components"),
            [entry("ui", "directory"), entry("Button.tsx", "file")]
        );
        assert_eq!(
            list_directory_entries(&files, "src/components/"),
            list_directory_entries(&files, "src/components")
        );
        let chain = owned(&[
            "packages/app/src/index.ts",
            "packages/app/src/lib/a.ts",
            "top.ts",
        ]);
        assert_eq!(
            list_directory_entries(&chain, ""),
            [
                entry("packages/app/src", "directory"),
                entry("top.ts", "file")
            ]
        );
        assert_eq!(
            list_directory_entries(&chain, "packages/app/src"),
            [entry("lib", "directory"), entry("index.ts", "file")]
        );
        assert_eq!(
            list_directory_entries(&owned(&["src/a.ts", "src-legacy/b.ts"]), "src"),
            [entry("a.ts", "file")]
        );
        let equal = owned(&["\u{e9}/a.ts", "e\u{301}/z.ts"]);
        assert_eq!(
            list_directory_entries(&equal, ""),
            [entry("\u{e9}", "directory"), entry("e\u{301}", "directory")]
        );
    }

    #[test]
    fn limit_follows_the_typescript_clamp() {
        assert_eq!(result_limit(None), 30);
        assert_eq!(result_limit(Some("0")), 30);
        assert_eq!(result_limit(Some("abc")), 30);
        assert_eq!(result_limit(Some("2.9")), 2);
        assert_eq!(result_limit(Some("-4")), 1);
        assert_eq!(result_limit(Some("500")), 100);
        assert_eq!(result_limit(Some("Infinity")), 100);
    }
}
