use anchor_lang::prelude::*;

use crate::engine::Outcome;

pub const DUEL_SEED: &[u8] = b"duel";
pub const VAULT_SEED: &[u8] = b"vault";

/// Allowed stakes, in lamports: 0.01, 0.05 and 0.1 SOL.
pub const STAKES: [u64; 3] = [10_000_000, 50_000_000, 100_000_000];
/// Countdown between the second player joining and lift-off.
pub const LAUNCH_SECS: i64 = 5;
/// After this long any flight may be ended, so money can never get stuck.
pub const MAX_FLIGHT_SECS: i64 = 180;
/// A randomness request older than this many rollup slots can be retried.
pub const REQUEST_TIMEOUT_SLOTS: u64 = 100;

/// One duel. Lives on Solana, flies on the Ephemeral Rollup.
/// `id` and `status` come first so the lobby can filter on them.
#[account]
#[derive(InitSpace)]
pub struct Duel {
    pub id: u64,
    pub status: DuelStatus,
    /// Lamports each player puts in.
    pub stake: u64,
    /// Creator first, challenger second.
    pub players: [Pubkey; 2],
    /// Temporary browser keys that may play without wallet popups.
    pub sessions: [Pubkey; 2],
    pub created_at: i64,
    pub launch_at: i64,
    /// Current multiplier in hundredths: 100 is 1.00x.
    pub multiplier: u32,
    pub ticks: u16,
    pub crashed: bool,
    /// Each player's cash-out multiplier, 0 until they cash out.
    pub cashed: [u32; 2],
    /// Waiting for a VRF result.
    pub pending: bool,
    /// Identifies the latest VRF request, so late results are ignored.
    pub nonce: u32,
    pub requested_slot: u64,
    pub outcome: Outcome,
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Debug, PartialEq, Eq)]
pub enum DuelStatus {
    /// Waiting for a challenger. The creator can still cancel.
    Open,
    /// Both stakes are in; the flight runs on the rollup.
    Flying,
    /// Crashed, or both cashed out. Ready to go back to Solana.
    Over,
    /// The result is back on Solana; the stakes can be paid out.
    Finished,
    Settled,
    Cancelled,
}

/// Holds both stakes. Never leaves Solana, so the money never moves to the rollup.
#[account]
#[derive(InitSpace)]
pub struct Vault {}

impl Duel {
    /// Which player (0 or 1) the signer is, by wallet or session key.
    pub fn seat(&self, signer: &Pubkey) -> Option<usize> {
        (0..2).find(|&i| {
            self.players[i] != Pubkey::default()
                && (*signer == self.players[i] || *signer == self.sessions[i])
        })
    }
}
