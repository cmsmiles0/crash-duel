#!/usr/bin/env bash
# Syncs the project into Ubuntu and compiles the program there.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
bash "$ROOT/scripts/sync.sh"
cd "$HOME/crash-duel"

# The program's address comes from this key. It is created once and kept out of git.
KEY=target/deploy/crash_duel-keypair.json
if [ ! -f "$KEY" ]; then
  mkdir -p target/deploy
  solana-keygen new --no-bip39-passphrase --silent --outfile "$KEY"
fi
ID="$(solana address -k "$KEY")"
for base in "$ROOT" "$HOME/crash-duel"; do
  sed -i "s/declare_id!(\"[^\"]*\")/declare_id!(\"$ID\")/" "$base/programs/crash-duel/src/lib.rs"
  sed -i "s/^crash_duel = \".*\"/crash_duel = \"$ID\"/" "$base/Anchor.toml"
done
echo "program id: $ID"

# Solana only accepts new SBPFv3 programs (SIMD-0500). Anchor 1.0.2 would pin an
# older compiler that cannot build them, so compile and write the IDL separately.
cargo-build-sbf --arch v3
readelf -h target/deploy/crash_duel.so | grep -q 'Flags:.*0x3' || { echo "not an SBPFv3 build"; exit 1; }
mkdir -p target/idl target/types
anchor idl build -o target/idl/crash_duel.json -t target/types/crash_duel.ts
cp Cargo.lock "$ROOT/Cargo.lock"
mkdir -p "$ROOT/app/src/idl"
cp target/idl/crash_duel.json target/types/crash_duel.ts "$ROOT/app/src/idl/"
ls -la target/deploy/*.so
