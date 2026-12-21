use anchor_lang::prelude::*;

#[error_code]
pub enum DuelError {
    #[msg("Stakes are 0.01, 0.05 or 0.1 SOL")]
    BadStake,
    #[msg("This duel is no longer open")]
    NotOpen,
    #[msg("You cannot duel yourself")]
    OwnDuel,
    #[msg("Only the creator can cancel")]
    NotCreator,
    #[msg("The rocket is not flying")]
    NotFlying,
    #[msg("The rocket has not launched yet")]
    NotLaunched,
    #[msg("Already waiting for the next tick")]
    TickPending,
    #[msg("This randomness is for an older request")]
    StaleRandomness,
    #[msg("Only the two players can do that")]
    Unauthorized,
    #[msg("You already cashed out")]
    AlreadyCashed,
    #[msg("The flight is still going")]
    StillFlying,
    #[msg("The result has not reached Solana yet")]
    NotFinished,
    #[msg("Wrong player account")]
    WrongPlayer,
}
