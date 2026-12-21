//! The flight rules, with no Solana code, so they can be tested on their own.
//!
//! Multipliers are in hundredths: 100 is 1.00x, 250 is 2.50x.

use anchor_lang::prelude::*;

/// Every flight starts at 1.00x.
pub const START: u32 = 100;
/// Each tick the multiplier grows by 7%.
pub const GROWTH_BPS: u64 = 700;
/// Each tick has a 6% chance to crash, decided by the VRF oracle.
pub const CRASH_BPS: u64 = 600;
/// No flight lasts longer than this. About 3,300x; it never matters in practice.
pub const MAX_TICKS: u16 = 120;

/// The multiplier one tick later.
pub fn grow(multiplier: u32) -> u32 {
    let step = (multiplier as u64 * GROWTH_BPS / 10_000).max(1);
    (multiplier as u64 + step).min(u32::MAX as u64) as u32
}

/// The multiplier after `ticks` ticks without a crash.
pub fn multiplier_at(ticks: u16) -> u32 {
    (0..ticks).fold(START, |m, _| grow(m))
}

/// A number from 0 to 9,999 taken from the oracle's randomness.
fn roll(randomness: &[u8; 32]) -> u64 {
    u64::from_le_bytes(randomness[..8].try_into().unwrap()) % 10_000
}

/// Whether the rocket crashes on this tick. `ticks` is how many it survived so far.
pub fn crashes(randomness: &[u8; 32], ticks: u16) -> bool {
    ticks + 1 >= MAX_TICKS || roll(randomness) < CRASH_BPS
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Debug, PartialEq, Eq)]
pub enum Outcome {
    Undecided,
    /// The creator cashed out higher.
    Creator,
    /// The challenger cashed out higher.
    Challenger,
    /// Same cash-out, or both crashed: everyone gets their stake back.
    Tie,
}

/// Who wins, from each player's cash-out (0 means they never cashed out).
pub fn outcome(cashed: [u32; 2]) -> Outcome {
    match cashed[0].cmp(&cashed[1]) {
        std::cmp::Ordering::Greater => Outcome::Creator,
        std::cmp::Ordering::Less => Outcome::Challenger,
        std::cmp::Ordering::Equal => Outcome::Tie,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn randomness(seed: u64) -> [u8; 32] {
        // A simple mixer is enough to spread test seeds evenly.
        let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ 0xD1B5_4A32_D192_ED03;
        x ^= x >> 31;
        x = x.wrapping_mul(0xBF58_476D_1CE4_E5B9);
        x ^= x >> 29;
        let mut out = [0u8; 32];
        out[..8].copy_from_slice(&x.to_le_bytes());
        out
    }

    #[test]
    fn multiplier_grows_seven_percent_a_tick() {
        assert_eq!(multiplier_at(0), 100);
        assert_eq!(multiplier_at(1), 107);
        assert_eq!(multiplier_at(2), 114);
        assert_eq!(multiplier_at(10), 190);
        assert_eq!(grow(multiplier_at(19)), multiplier_at(20));
        // Always rises, even if a step would round to nothing.
        assert_eq!(grow(1), 2);
        // Never overflows.
        assert!(multiplier_at(MAX_TICKS) > 250_000);
    }

    #[test]
    fn about_six_percent_of_ticks_crash() {
        let trials = 200_000;
        let crashed = (0..trials).filter(|&s| crashes(&randomness(s), 0)).count();
        let rate = crashed as f64 / trials as f64;
        assert!((0.055..0.065).contains(&rate), "crash rate {rate}");
    }

    #[test]
    fn flights_end_by_the_last_tick() {
        assert!(crashes(&[255; 32], MAX_TICKS - 1));
        let mut longest = 0;
        for seed in 0..5_000u64 {
            let mut ticks = 0u16;
            while !crashes(&randomness(seed * 1_000 + ticks as u64), ticks) {
                ticks += 1;
            }
            longest = longest.max(ticks);
            assert!(ticks < MAX_TICKS);
        }
        assert!(longest > 60, "long flights happen too: {longest}");
    }

    #[test]
    fn higher_cash_out_wins_and_crashing_loses() {
        assert_eq!(outcome([250, 180]), Outcome::Creator);
        assert_eq!(outcome([150, 0]), Outcome::Creator);
        assert_eq!(outcome([0, 107]), Outcome::Challenger);
        assert_eq!(outcome([0, 0]), Outcome::Tie);
        assert_eq!(outcome([214, 214]), Outcome::Tie);
    }
}
