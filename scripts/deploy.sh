#!/usr/bin/env bash
# Publishes the compiled program to Solana devnet. Run build.sh and test.sh first.
# If the upload is interrupted, run this again: it continues where it stopped.
set -euo pipefail
cd "$HOME/crash-duel"
RPC="${RPC:-https://rpc.magicblock.app/devnet}" # the public devnet RPC throttles uploads
PROGRAM=target/deploy/crash_duel-keypair.json
BUFFER=target/deploy/upload-keypair.json
[ -f "$BUFFER" ] || solana-keygen new --no-bip39-passphrase --silent --outfile "$BUFFER"

solana program deploy target/deploy/crash_duel.so \
  --program-id "$PROGRAM" --buffer "$BUFFER" \
  --url "$RPC" --use-rpc --max-sign-attempts 60 --with-compute-unit-price 10000
rm "$BUFFER"
solana program show "$(solana address -k "$PROGRAM")" --url "$RPC"
solana balance --url "$RPC"
