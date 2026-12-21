#!/usr/bin/env bash
# Rule tests, then whole games on a simulated Solana + Ephemeral Rollup + VRF.
# Run scripts/build.sh first.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
bash "$ROOT/scripts/sync.sh"
cd "$HOME/crash-duel"
# MagicBlock's simulator needs a newer Rust than the program itself.
rustup toolchain list | grep -q '^stable' || rustup toolchain install stable --profile minimal
cargo test -p crash-duel
cargo +stable test --manifest-path tests-magicsvm/Cargo.toml -- --nocapture
