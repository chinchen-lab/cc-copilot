//! `GET git-status?cwd=`: branch, divergence and changed files, with paths
//! relative to the requested cwd.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};

use axum::extract::State;
use axum::http::{StatusCode, Uri};
use axum::response::Response;
use serde::Serialize;
use tokio::sync::watch;

use crate::FilesState;
use crate::git::{resolve_git_project, run_git};
use crate::http::{error, json, query_param};
use crate::paths::native;

type StatusOutcome = Result<Arc<(BranchInfo, Vec<StatusFile>)>, String>;
type InFlightStatusRuns = HashMap<String, (u64, Weak<SharedStatusRun>)>;

struct SharedStatusRun {
    task: tokio::task::JoinHandle<()>,
    rx: watch::Receiver<Option<StatusOutcome>>,
}

impl Drop for SharedStatusRun {
    fn drop(&mut self) {
        // When the last waiter disconnects, abort the task so the `git status`
        // subprocess (`kill_on_drop(true)`) is killed immediately.
        self.task.abort();
    }
}

/// Coalesces concurrent `git status` runs for the same repository root while
/// still letting the command cancel when every caller disconnects.
#[derive(Default)]
pub struct GitStatusCoordinator {
    in_flight: Arc<Mutex<InFlightStatusRuns>>,
    next_id: AtomicU64,
}

impl GitStatusCoordinator {
    async fn read(&self, root: &str, force_fresh: bool) -> StatusOutcome {
        let run = {
            let mut in_flight = self
                .in_flight
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            in_flight.retain(|_, (_, weak)| weak.strong_count() > 0);
            if !force_fresh
                && let Some((_, existing)) = in_flight.get(root)
                && let Some(shared) = existing.upgrade()
            {
                shared
            } else {
                let id = self.next_id.fetch_add(1, Ordering::Relaxed) + 1;
                let (tx, rx) = watch::channel(None);
                let root_for_task = root.to_owned();
                let map_for_task = Arc::clone(&self.in_flight);
                let task = tokio::spawn(async move {
                    let args = [
                        "-c",
                        "color.status=false",
                        "status",
                        "--porcelain=v1",
                        "--branch",
                        "-z",
                        "--untracked-files=all",
                    ];
                    let outcome = match run_git(&root_for_task, &args).await {
                        Ok(stdout) => Ok(Arc::new(parse_git_status(&stdout))),
                        Err(cause) => Err(cause.to_string()),
                    };
                    let mut in_flight = map_for_task
                        .lock()
                        .unwrap_or_else(|poisoned| poisoned.into_inner());
                    if in_flight
                        .get(&root_for_task)
                        .is_some_and(|(current_id, _)| *current_id == id)
                    {
                        in_flight.remove(&root_for_task);
                    }
                    drop(in_flight);
                    let _ = tx.send(Some(outcome));
                });
                let shared = Arc::new(SharedStatusRun { task, rx });
                in_flight.insert(root.to_owned(), (id, Arc::downgrade(&shared)));
                shared
            }
        };

        let mut rx = run.rx.clone();
        if rx.wait_for(Option::is_some).await.is_ok()
            && let Some(outcome) = rx.borrow().clone()
        {
            return outcome;
        }
        Err("git status was cancelled".to_owned())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusFile {
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub original_path: Option<String>,
    pub index_status: String,
    pub work_tree_status: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BranchInfo {
    pub branch: Option<String>,
    pub upstream: Option<String>,
    pub ahead: u64,
    pub behind: u64,
    pub detached: bool,
}

fn count_after(detail: &str, label: &str) -> u64 {
    let Some(start) = detail.find(label) else {
        return 0;
    };
    let digits: String = detail[start + label.len()..]
        .chars()
        .take_while(char::is_ascii_digit)
        .collect();
    digits.parse().unwrap_or(0)
}

fn non_empty(text: &str) -> Option<String> {
    let text = text.trim();
    (!text.is_empty()).then(|| text.to_owned())
}

/// The `## branch...upstream [ahead N, behind M]` header of porcelain v1.
pub fn parse_branch_header(header: &str) -> BranchInfo {
    let value = header.strip_prefix("##").map_or(header, str::trim_start);
    if value == "HEAD (no branch)" {
        return BranchInfo {
            branch: None,
            upstream: None,
            ahead: 0,
            behind: 0,
            detached: true,
        };
    }

    let normalized = ["No commits yet on", "Initial commit on"]
        .iter()
        .find_map(|lead| {
            let rest = value.strip_prefix(lead)?;
            let trimmed = rest.trim_start();
            (trimmed.len() < rest.len()).then_some(trimmed)
        })
        .unwrap_or(value);
    let tracking = normalized.find("...");
    let detail_start = normalized.find(" [");
    let branch_end = tracking.or(detail_start).unwrap_or(normalized.len());
    let upstream_end = detail_start.unwrap_or(normalized.len());
    let upstream =
        tracking.and_then(|start| normalized.get(start + 3..upstream_end).and_then(non_empty));
    let detail = detail_start.map_or("", |start| &normalized[start..]);
    BranchInfo {
        branch: non_empty(&normalized[..branch_end]),
        upstream,
        ahead: count_after(detail, "ahead "),
        behind: count_after(detail, "behind "),
        detached: false,
    }
}

/// `git status --porcelain=v1 --branch -z` output.
pub fn parse_git_status(output: &str) -> (BranchInfo, Vec<StatusFile>) {
    let mut records = output.split('\0');
    let branch = parse_branch_header(records.next().unwrap_or_default());
    let mut files = Vec::new();
    while let Some(record) = records.next() {
        if record.len() < 3 || !(1..=3).all(|i| record.is_char_boundary(i)) {
            continue;
        }
        let index_status = &record[..1];
        let work_tree_status = &record[1..2];
        let renamed_or_copied = format!("{index_status}{work_tree_status}").contains(['R', 'C']);
        let original_path = if renamed_or_copied {
            records
                .next()
                .filter(|path| !path.is_empty())
                .map(str::to_owned)
        } else {
            None
        };
        files.push(StatusFile {
            path: record[3..].to_owned(),
            original_path,
            index_status: index_status.to_owned(),
            work_tree_status: work_tree_status.to_owned(),
        });
    }
    (branch, files)
}

/// Git prints paths relative to the repository root, but the panel works
/// relative to the requested cwd: strip the root-to-cwd prefix and drop
/// entries outside the cwd.
pub fn relativize_to_cwd(
    files: Vec<StatusFile>,
    root: &str,
    project_path: &str,
) -> Vec<StatusFile> {
    let Some(prefix) = native::relative_inside(root, project_path) else {
        return Vec::new();
    };
    if prefix.is_empty() {
        return files;
    }
    let strip = |path: &str| path.strip_prefix(&format!("{prefix}/")).map(str::to_owned);
    files
        .into_iter()
        .filter_map(|file| {
            Some(StatusFile {
                path: strip(&file.path)?,
                original_path: file.original_path.as_deref().and_then(strip),
                ..file
            })
        })
        .collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RepositoryStatus {
    is_repository: bool,
    root: String,
    #[serde(flatten)]
    branch: BranchInfo,
    files: Vec<StatusFile>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NoRepository {
    is_repository: bool,
    files: [(); 0],
}

pub async fn handler(State(state): State<FilesState>, uri: Uri) -> Response {
    let query = uri.query();
    let cwd = query_param(query, "cwd").unwrap_or_default();
    let force_fresh = query_param(query, "refresh").as_deref() == Some("1");
    let project = match resolve_git_project(&cwd).await {
        Ok(project) => project,
        Err(failure) => return failure.respond(),
    };
    let Some(root) = project.root else {
        return json(
            StatusCode::OK,
            &NoRepository {
                is_repository: false,
                files: [],
            },
        );
    };

    let snapshot = match state.git_status.read(&root, force_fresh).await {
        Ok(snapshot) => snapshot,
        Err(cause) => {
            tracing::warn!(%cause, %root, "Unable to read git status");
            return error(500, "Unable to read git status");
        }
    };
    let (branch, files) = snapshot.as_ref();
    json(
        StatusCode::OK,
        &RepositoryStatus {
            is_repository: true,
            files: relativize_to_cwd(files.clone(), &root, &project.project_path),
            root,
            branch: branch.clone(),
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, original: Option<&str>, index: &str, work_tree: &str) -> StatusFile {
        StatusFile {
            path: path.to_owned(),
            original_path: original.map(str::to_owned),
            index_status: index.to_owned(),
            work_tree_status: work_tree.to_owned(),
        }
    }

    #[test]
    fn parses_divergence_and_rename_records() {
        let (branch, files) = parse_git_status(
            "## feature...origin/feature [ahead 2, behind 1]\0R  src/new.ts\0src/old.ts\0 M README.md\0",
        );
        assert_eq!(
            branch,
            BranchInfo {
                branch: Some("feature".into()),
                upstream: Some("origin/feature".into()),
                ahead: 2,
                behind: 1,
                detached: false,
            }
        );
        assert_eq!(
            files,
            [
                file("src/new.ts", Some("src/old.ts"), "R", " "),
                file("README.md", None, " ", "M")
            ]
        );
    }

    #[test]
    fn parses_every_header_shape() {
        let header = |text: &str| parse_branch_header(text);
        assert!(header("## HEAD (no branch)").detached);
        assert_eq!(header("## main").branch.as_deref(), Some("main"));
        assert_eq!(header("## main").upstream, None);
        assert_eq!(
            header("## No commits yet on main").branch.as_deref(),
            Some("main")
        );
        assert_eq!(
            header("## Initial commit on dev").branch.as_deref(),
            Some("dev")
        );
        let behind = header("## main...origin/main [behind 3]");
        assert_eq!((behind.ahead, behind.behind), (0, 3));
        assert_eq!(behind.upstream.as_deref(), Some("origin/main"));
        let gone = header("## main...origin/main [gone]");
        assert_eq!(gone.upstream.as_deref(), Some("origin/main"));
        assert_eq!((gone.ahead, gone.behind), (0, 0));
        assert_eq!(header("").branch, None);
    }

    #[test]
    fn relativizes_paths_and_drops_entries_outside_the_cwd() {
        let files = vec![
            file("packages/app/src/index.ts", None, " ", "M"),
            file(
                "packages/app/renamed.ts",
                Some("packages/app/old.ts"),
                "R",
                " ",
            ),
            file("packages/other/file.ts", None, " ", "M"),
            file(
                "packages/app/moved-in.ts",
                Some("packages/other/out.ts"),
                "R",
                " ",
            ),
        ];
        let root = native::resolve(&["/repo"]);
        let nested = native::resolve(&[&root, "packages", "app"]);
        assert_eq!(
            relativize_to_cwd(files.clone(), &root, &nested),
            [
                file("src/index.ts", None, " ", "M"),
                file("renamed.ts", Some("old.ts"), "R", " "),
                file("moved-in.ts", None, "R", " "),
            ]
        );
        assert_eq!(relativize_to_cwd(files.clone(), &root, &root), files);
    }

    #[tokio::test]
    async fn concurrent_status_reads_share_one_in_flight_run_and_clear_afterward() {
        let dir = tempfile::TempDir::new().unwrap();
        let init = std::process::Command::new("git")
            .args(["init", "-q"])
            .current_dir(dir.path())
            .status()
            .unwrap();
        assert!(init.success());
        std::fs::write(dir.path().join("note.txt"), "hello").unwrap();

        let root = dir.path().to_str().unwrap();
        let coordinator = GitStatusCoordinator::default();
        let (first, second) =
            tokio::join!(coordinator.read(root, false), coordinator.read(root, false));
        let first = first.unwrap();
        let second = second.unwrap();
        assert!(Arc::ptr_eq(&first, &second));
        assert_eq!(first.1.len(), 1);
        assert!(
            coordinator
                .in_flight
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner())
                .is_empty()
        );
    }

    #[tokio::test]
    async fn refresh_starts_a_new_status_run_and_dropping_sole_waiter_cancels_cleanly() {
        let dir = tempfile::TempDir::new().unwrap();
        let init = std::process::Command::new("git")
            .args(["init", "-q"])
            .current_dir(dir.path())
            .status()
            .unwrap();
        assert!(init.success());
        std::fs::write(dir.path().join("note.txt"), "hello").unwrap();

        let root = dir.path().to_str().unwrap();
        let coordinator = GitStatusCoordinator::default();

        // A forced refresh must not share an in-flight snapshot with an earlier caller.
        let (normal, refreshed) =
            tokio::join!(coordinator.read(root, false), coordinator.read(root, true));
        assert!(!Arc::ptr_eq(&normal.unwrap(), &refreshed.unwrap()));

        // Dropping the only caller cancels its run and a subsequent read recovers cleanly.
        {
            let mut cancelled = Box::pin(coordinator.read(root, false));
            tokio::select! {
                _ = &mut cancelled => {}
                _ = tokio::task::yield_now() => {}
            }
        }
        let recovered = coordinator.read(root, false).await.unwrap();
        assert_eq!(recovered.1.len(), 1);
    }
}
