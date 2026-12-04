import { homedir } from "node:os"
import { delimiter, join } from "node:path"

/** rustup may be installed even when this shell has not loaded its env file. */
export function requireCargoForBuild(env: NodeJS.ProcessEnv = process.env) {
  const cargoHome = env.CARGO_HOME?.trim() || join(env.HOME || homedir(), ".cargo")
  const path = [env.PATH ?? "", join(cargoHome, "bin")].filter(Boolean).join(delimiter)
  const command = Bun.which("cargo", { PATH: path })
  if (!command) {
    throw new Error(
      "build:core: cargo was not found on PATH or in " + join(cargoHome, "bin") + ". "
      + "Install Rust from https://rustup.rs (rust-toolchain.toml picks the version). "
      + "If Rust is already installed, check CARGO_HOME or run `. \"$HOME/.cargo/env\"`, then retry.",
    )
  }
  return { command, env: { ...env, PATH: path } }
}
