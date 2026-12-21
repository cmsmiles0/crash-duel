//! Crash Duel: two players ride one rocket. Cash out higher than your rival before
//! it crashes, and take both stakes.
//!
//! Solana holds the money: `create_duel`, `cancel_duel`, `join_duel`, `settle_duel`.
//! The Ephemeral Rollup runs the flight: `tick`, `tick_callback`, `cash_out`,
//! `finish_duel`. MagicBlock's VRF decides every tick, so nobody can know the crash
//! point in advance.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use ephemeral_rollups_sdk::{
    anchor::{commit, delegate, ephemeral, vrf, vrf_callback},
    cpi::DelegateConfig,
    ephem::MagicIntentBundleBuilder,
    vrf::{
        self,
        instructions::{create_request_scoped_randomness_ix, RequestRandomnessParams},
        types::SerializableAccountMeta,
    },
};

pub mod engine;
pub mod error;
pub mod state;

use engine::{crashes, grow, multiplier_at, outcome, Outcome, START};
use error::DuelError;
use state::*;

declare_id!("4W3HFWQroaGQ4hhHubJBoo8ch5D2bJ8HR6pnnHp4GqjU");

#[ephemeral]
#[program]
pub mod crash_duel {
    use super::*;

    /// Solana: stake and open a duel for anyone to join.
    pub fn create_duel(ctx: Context<CreateDuel>, id: u64, stake: u64, session: Pubkey) -> Result<()> {
        require!(STAKES.contains(&stake), DuelError::BadStake);
        pay_in(&ctx.accounts.creator, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;

        let duel = &mut ctx.accounts.duel;
        duel.id = id;
        duel.status = DuelStatus::Open;
        duel.stake = stake;
        duel.players = [ctx.accounts.creator.key(), Pubkey::default()];
        duel.sessions = [session, Pubkey::default()];
        duel.created_at = Clock::get()?.unix_timestamp;
        duel.multiplier = START;
        duel.outcome = Outcome::Undecided;
        duel.bump = ctx.bumps.duel;
        duel.vault_bump = ctx.bumps.vault;
        Ok(())
    }

    /// Solana: take back the stake while nobody has joined. Both accounts close,
    /// so the creator also gets back the rent they paid to open the duel.
    pub fn cancel_duel(ctx: Context<CancelDuel>) -> Result<()> {
        require!(ctx.accounts.duel.status == DuelStatus::Open, DuelError::NotOpen);
        Ok(())
    }

    /// Solana: match the stake and start the countdown. Sent together with
    /// `delegate_duel`, which hands the duel to the rollup.
    pub fn join_duel(ctx: Context<JoinDuel>, session: Pubkey) -> Result<()> {
        let duel = &mut ctx.accounts.duel;
        require!(duel.status == DuelStatus::Open, DuelError::NotOpen);
        require!(
            ctx.accounts.challenger.key() != duel.players[0],
            DuelError::OwnDuel
        );
        let stake = duel.stake;
        pay_in(&ctx.accounts.challenger, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;

        let duel = &mut ctx.accounts.duel;
        duel.players[1] = ctx.accounts.challenger.key();
        duel.sessions[1] = session;
        duel.launch_at = Clock::get()?.unix_timestamp + LAUNCH_SECS;
        duel.status = DuelStatus::Flying;
        Ok(())
    }

    /// Solana: hand a joined duel to the Ephemeral Rollup.
    pub fn delegate_duel(ctx: Context<DelegateDuel>, id: u64) -> Result<()> {
        // Only a duel about to fly may go: `finish_duel` is the only way back.
        {
            let data = ctx.accounts.duel.try_borrow_data()?;
            let duel = Duel::try_deserialize(&mut &data[..])?;
            require!(
                duel.status == DuelStatus::Flying && duel.ticks == 0,
                DuelError::NotFlying
            );
        }
        ctx.accounts.delegate_duel(
            &ctx.accounts.payer,
            &[DUEL_SEED, &id.to_le_bytes()],
            DelegateConfig {
                validator: ctx.remaining_accounts.first().map(|acc| acc.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Rollup: ask the VRF oracle whether the rocket climbs or crashes next.
    /// Either player's client sends this as soon as the previous tick lands.
    pub fn tick(ctx: Context<Tick>) -> Result<()> {
        let clock = Clock::get()?;
        let duel = &mut ctx.accounts.duel;
        require!(duel.status == DuelStatus::Flying, DuelError::NotFlying);
        require!(clock.unix_timestamp >= duel.launch_at, DuelError::NotLaunched);
        require!(
            !duel.pending || clock.slot > duel.requested_slot + REQUEST_TIMEOUT_SLOTS,
            DuelError::TickPending
        );

        duel.pending = true;
        duel.nonce = duel.nonce.wrapping_add(1);
        duel.requested_slot = clock.slot;

        let nonce = duel.nonce.to_le_bytes();
        let mut caller_seed = duel.key().to_bytes();
        for (seed, byte) in caller_seed.iter_mut().zip(nonce) {
            *seed ^= byte;
        }

        let ix = create_request_scoped_randomness_ix(RequestRandomnessParams {
            payer: ctx.accounts.signer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: ID,
            callback_discriminator: instruction::TickCallback::DISCRIMINATOR.to_vec(),
            caller_seed,
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: ctx.accounts.duel.key(),
                is_signer: false,
                is_writable: true,
            }]),
            callback_args: Some(nonce.to_vec()),
            ..Default::default()
        });
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.signer.to_account_info(), &ix)?;
        Ok(())
    }

    /// Rollup: called by the VRF oracle only. The rocket climbs or crashes.
    pub fn tick_callback(ctx: Context<TickCallback>, randomness: [u8; 32], nonce: u32) -> Result<()> {
        let duel = &mut ctx.accounts.duel;
        require!(duel.status == DuelStatus::Flying, DuelError::NotFlying);
        require!(
            duel.pending && duel.nonce == nonce,
            DuelError::StaleRandomness
        );
        duel.pending = false;
        if crashes(&randomness, duel.ticks) {
            duel.crashed = true;
            duel.status = DuelStatus::Over;
        } else {
            duel.multiplier = grow(duel.multiplier);
            duel.ticks += 1;
        }
        Ok(())
    }

    /// Rollup: lock in the current multiplier. No wallet popup: the session key signs.
    /// `at` is the multiplier the player saw when they tapped. Ticks keep landing
    /// while the cash-out travels, so the player gets what they saw, never more than
    /// the rocket has reached, and never less than one tick of growth.
    pub fn cash_out(ctx: Context<CashOut>, at: u32) -> Result<()> {
        let duel = &mut ctx.accounts.duel;
        let seat = duel
            .seat(&ctx.accounts.signer.key())
            .ok_or(DuelError::Unauthorized)?;
        require!(duel.status == DuelStatus::Flying, DuelError::NotFlying);
        require!(duel.ticks > 0, DuelError::NotLaunched);
        require!(duel.cashed[seat] == 0, DuelError::AlreadyCashed);
        duel.cashed[seat] = at.clamp(multiplier_at(1), duel.multiplier);
        if duel.cashed.iter().all(|&c| c > 0) {
            duel.status = DuelStatus::Over;
        }
        Ok(())
    }

    /// Rollup: send the result back to Solana. Anyone may call it once the flight
    /// is over, or once it has run too long, so the stakes can never get stuck.
    pub fn finish_duel(ctx: Context<FinishDuel>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let duel = &mut ctx.accounts.duel;
        let stuck = duel.status == DuelStatus::Flying && now > duel.launch_at + MAX_FLIGHT_SECS;
        require!(duel.status == DuelStatus::Over || stuck, DuelError::StillFlying);
        duel.status = DuelStatus::Finished;
        duel.pending = false;
        duel.outcome = outcome(duel.cashed);
        // Write the account before the commit reads it.
        duel.exit(&crate::ID)?;

        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.duel.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Solana: pay the winner both stakes, or refund each player on a tie.
    /// Anyone may call this; the money only ever goes to the players. Then both
    /// accounts close and their rent goes back to the creator, who paid it.
    pub fn settle_duel(ctx: Context<SettleDuel>) -> Result<()> {
        let duel = &mut ctx.accounts.duel;
        require!(duel.status == DuelStatus::Finished, DuelError::NotFinished);
        duel.status = DuelStatus::Settled;
        let stake = duel.stake;
        let result = duel.outcome;

        let vault = ctx.accounts.vault.to_account_info();
        let creator = ctx.accounts.creator.to_account_info();
        let challenger = ctx.accounts.challenger.to_account_info();
        vault.sub_lamports(2 * stake)?;
        match result {
            Outcome::Creator => {
                creator.add_lamports(2 * stake)?;
            }
            Outcome::Challenger => {
                challenger.add_lamports(2 * stake)?;
            }
            Outcome::Tie | Outcome::Undecided => {
                creator.add_lamports(stake)?;
                challenger.add_lamports(stake)?;
            }
        }
        Ok(())
    }
}

/// Moves a stake from a player's wallet into the duel's vault.
fn pay_in<'info>(
    from: &Signer<'info>,
    vault: &Account<'info, Vault>,
    system_program: &Program<'info, System>,
    stake: u64,
) -> Result<()> {
    transfer(
        CpiContext::new(
            system_program.key(),
            Transfer {
                from: from.to_account_info(),
                to: vault.to_account_info(),
            },
        ),
        stake,
    )
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct CreateDuel<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Duel::INIT_SPACE,
        seeds = [DUEL_SEED, &id.to_le_bytes()],
        bump,
    )]
    pub duel: Box<Account<'info, Duel>>,
    #[account(
        init,
        payer = creator,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, duel.key().as_ref()],
        bump,
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelDuel<'info> {
    #[account(mut, address = duel.players[0] @ DuelError::NotCreator)]
    pub creator: Signer<'info>,
    #[account(mut, close = creator, seeds = [DUEL_SEED, &duel.id.to_le_bytes()], bump = duel.bump)]
    pub duel: Box<Account<'info, Duel>>,
    /// Closing hands the creator everything in it: the stake and the rent.
    #[account(mut, close = creator, seeds = [VAULT_SEED, duel.key().as_ref()], bump = duel.vault_bump)]
    pub vault: Account<'info, Vault>,
}

#[derive(Accounts)]
pub struct JoinDuel<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    #[account(mut, seeds = [DUEL_SEED, &duel.id.to_le_bytes()], bump = duel.bump)]
    pub duel: Box<Account<'info, Duel>>,
    #[account(mut, seeds = [VAULT_SEED, duel.key().as_ref()], bump = duel.vault_bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(id: u64)]
pub struct DelegateDuel<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: read by hand in the handler; the seeds tie it to the duel id.
    #[account(mut, del, seeds = [DUEL_SEED, &id.to_le_bytes()], bump)]
    pub duel: UncheckedAccount<'info>,
}

#[vrf]
#[derive(Accounts)]
pub struct Tick<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [DUEL_SEED, &duel.id.to_le_bytes()],
        bump = duel.bump,
        constraint = duel.seat(&signer.key()).is_some() @ DuelError::Unauthorized,
    )]
    pub duel: Box<Account<'info, Duel>>,
    /// CHECK: pinned to MagicBlock's rollup queue.
    #[account(mut, address = vrf::consts::DEFAULT_EPHEMERAL_QUEUE)]
    pub oracle_queue: UncheckedAccount<'info>,
}

#[vrf_callback]
#[derive(Accounts)]
pub struct TickCallback<'info> {
    #[account(mut)]
    pub duel: Box<Account<'info, Duel>>,
}

#[derive(Accounts)]
pub struct CashOut<'info> {
    pub signer: Signer<'info>,
    #[account(mut, seeds = [DUEL_SEED, &duel.id.to_le_bytes()], bump = duel.bump)]
    pub duel: Box<Account<'info, Duel>>,
}

#[commit]
#[derive(Accounts)]
pub struct FinishDuel<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [DUEL_SEED, &duel.id.to_le_bytes()], bump = duel.bump)]
    pub duel: Box<Account<'info, Duel>>,
}

#[derive(Accounts)]
pub struct SettleDuel<'info> {
    #[account(mut, close = creator, seeds = [DUEL_SEED, &duel.id.to_le_bytes()], bump = duel.bump)]
    pub duel: Box<Account<'info, Duel>>,
    /// Closes after the payout, so only its rent is left to hand back.
    #[account(mut, close = creator, seeds = [VAULT_SEED, duel.key().as_ref()], bump = duel.vault_bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: must be the duel's creator.
    #[account(mut, address = duel.players[0] @ DuelError::WrongPlayer)]
    pub creator: UncheckedAccount<'info>,
    /// CHECK: must be the duel's challenger.
    #[account(mut, address = duel.players[1] @ DuelError::WrongPlayer)]
    pub challenger: UncheckedAccount<'info>,
}
