//! Plays whole duels against a simulated Solana, Ephemeral Rollup and VRF oracle.

use {
    anchor_lang::{prelude::Pubkey, system_program, AccountDeserialize, Id},
    crash_duel::{accounts, engine::Outcome, instruction, state::*},
    magicsvm::{
        MagicSVM,
        TransactionTarget::{self, Base, Ephemeral},
    },
    solana_clock::Clock,
    solana_instruction::{AccountMeta, Instruction},
    solana_keypair::Keypair,
    solana_native_token::LAMPORTS_PER_SOL,
    solana_signer::Signer,
    test_utils::{
        airdrop, as_address, as_pubkey, boot, client_ix,
        delegate_buffer_pda_from_delegated_account_and_owner_program,
        delegation_metadata_pda_from_delegated_account,
        delegation_record_pda_from_delegated_account, is_delegated, send_ix, send_ixs, sign_tx,
        DelegationProgram, MagicProgram, MAGIC_CONTEXT_ID,
    },
};

const VRF_PROGRAM_ID: Pubkey =
    Pubkey::from_str_const("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
const EPHEMERAL_QUEUE: Pubkey =
    Pubkey::from_str_const("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");
const SLOT_HASHES: Pubkey = Pubkey::from_str_const("SysvarS1otHashes111111111111111111111111111");
const NOW: i64 = 1_800_000_000;
const STAKE: u64 = STAKES[0];

fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &crash_duel::ID).0
}

fn duel_key(id: u64) -> Pubkey {
    pda(&[DUEL_SEED, &id.to_le_bytes()])
}

fn vault_key(id: u64) -> Pubkey {
    pda(&[VAULT_SEED, duel_key(id).as_ref()])
}

fn ix(data: impl anchor_lang::InstructionData, accs: impl anchor_lang::ToAccountMetas) -> Instruction {
    client_ix(as_address(crash_duel::ID), data, accs)
}

fn set_time(svm: &mut MagicSVM, unix_timestamp: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = unix_timestamp;
    svm.set_sysvar(&clock);
}

fn key(signer: &Keypair) -> Pubkey {
    as_pubkey(&signer.pubkey())
}

struct Table {
    svm: MagicSVM,
    creator: Keypair,
    challenger: Keypair,
    sessions: [Keypair; 2],
    stranger: Keypair,
}

impl Table {
    fn new() -> Self {
        let creator = Keypair::new();
        let mut svm = boot(
            env!("CARGO_MANIFEST_DIR"),
            "crash_duel",
            as_address(crash_duel::ID),
            &creator,
            5 * LAMPORTS_PER_SOL,
        );
        set_time(&mut svm, NOW);
        let (challenger, stranger) = (Keypair::new(), Keypair::new());
        airdrop(&mut svm, &challenger.pubkey(), 5 * LAMPORTS_PER_SOL);
        airdrop(&mut svm, &stranger.pubkey(), LAMPORTS_PER_SOL);
        Table {
            svm,
            creator,
            challenger,
            sessions: [Keypair::new(), Keypair::new()],
            stranger,
        }
    }

    fn duel(&self, target: TransactionTarget, id: u64) -> Duel {
        let account = self
            .svm
            .get_account_for(target, &as_address(duel_key(id)))
            .expect("duel account");
        Duel::try_deserialize(&mut &account.data[..]).expect("decode duel")
    }

    fn balance(&self, who: &Pubkey) -> u64 {
        self.svm.get_balance(&as_address(*who)).unwrap_or(0)
    }

    fn create_ix(&self, id: u64, stake: u64) -> Instruction {
        ix(
            instruction::CreateDuel {
                id,
                stake,
                session: key(&self.sessions[0]),
            },
            accounts::CreateDuel {
                creator: key(&self.creator),
                duel: duel_key(id),
                vault: vault_key(id),
                system_program: system_program::ID,
            },
        )
    }

    fn create(&mut self, id: u64) {
        let create = self.create_ix(id, STAKE);
        send_ix(&mut self.svm, Base, &[&self.creator], create, "create_duel");
    }

    fn join_ixs(&self, id: u64, challenger: &Keypair) -> Vec<Instruction> {
        let duel = duel_key(id);
        let join = ix(
            instruction::JoinDuel {
                session: key(&self.sessions[1]),
            },
            accounts::JoinDuel {
                challenger: key(challenger),
                duel,
                vault: vault_key(id),
                system_program: system_program::ID,
            },
        );
        let mut delegate = ix(
            instruction::DelegateDuel { id },
            accounts::DelegateDuel {
                payer: key(challenger),
                buffer_duel: delegate_buffer_pda_from_delegated_account_and_owner_program(
                    &duel,
                    &crash_duel::ID,
                ),
                delegation_record_duel: delegation_record_pda_from_delegated_account(&duel),
                delegation_metadata_duel: delegation_metadata_pda_from_delegated_account(&duel),
                duel,
                owner_program: crash_duel::ID,
                delegation_program: DelegationProgram::id(),
                system_program: system_program::ID,
            },
        );
        delegate
            .accounts
            .push(AccountMeta::new_readonly(self.svm.validator_identity(), false));
        vec![join, delegate]
    }

    fn join(&mut self, id: u64) {
        let challenger = self.challenger.insecure_clone();
        let ixs = self.join_ixs(id, &challenger);
        send_ixs(&mut self.svm, Base, &[&challenger], ixs, "join + delegate");
        assert!(is_delegated(&self.svm, &as_address(duel_key(id))));
    }

    fn tick_ix(&self, id: u64, signer: &Keypair) -> Instruction {
        ix(
            instruction::Tick {},
            accounts::Tick {
                signer: key(signer),
                duel: duel_key(id),
                oracle_queue: EPHEMERAL_QUEUE,
                program_identity: pda(&[b"identity"]),
                vrf_program: VRF_PROGRAM_ID,
                slot_hashes: SLOT_HASHES,
                system_program: system_program::ID,
            },
        )
    }

    fn cash_out_ix(&self, id: u64, signer: &Keypair) -> Instruction {
        self.cash_out_at_ix(id, signer, u32::MAX)
    }

    fn cash_out_at_ix(&self, id: u64, signer: &Keypair, at: u32) -> Instruction {
        ix(
            instruction::CashOut { at },
            accounts::CashOut {
                signer: key(signer),
                duel: duel_key(id),
            },
        )
    }

    fn finish_ix(&self, id: u64, signer: &Keypair) -> Instruction {
        ix(
            instruction::FinishDuel {},
            accounts::FinishDuel {
                payer: key(signer),
                duel: duel_key(id),
                magic_program: MagicProgram::id(),
                magic_context: MAGIC_CONTEXT_ID,
            },
        )
    }

    fn settle_ix(&self, id: u64, creator: Pubkey, challenger: Pubkey) -> Instruction {
        ix(
            instruction::SettleDuel {},
            accounts::SettleDuel {
                duel: duel_key(id),
                vault: vault_key(id),
                creator,
                challenger,
            },
        )
    }

    /// Lets the oracle answer every pending request.
    fn oracle_answers(&mut self) {
        let slot = self.svm.get_sysvar::<Clock>().slot;
        for result in self.svm.warp_to_slot(slot + 1) {
            if let Err(failed) = result {
                panic!("callback failed: {:?}\n{:#?}", failed.err, failed.meta.logs);
            }
        }
    }

    /// One tick, requested by the given seat's session key. Returns false once crashed.
    fn tick(&mut self, id: u64, seat: usize) -> bool {
        let session = self.sessions[seat].insecure_clone();
        let request = self.tick_ix(id, &session);
        send_ix(&mut self.svm, Ephemeral, &[&session], request, "tick");
        assert!(self.duel(Ephemeral, id).pending);
        self.oracle_answers();
        let duel = self.duel(Ephemeral, id);
        assert!(!duel.pending);
        !duel.crashed
    }

    fn cash_out(&mut self, id: u64, seat: usize) {
        let session = self.sessions[seat].insecure_clone();
        let now = self.duel(Ephemeral, id).multiplier;
        // Asking for more than the rocket reached pays what it reached.
        let cash = self.cash_out_ix(id, &session);
        send_ix(&mut self.svm, Ephemeral, &[&session], cash, "cash_out");
        assert_eq!(self.duel(Ephemeral, id).cashed[seat], now);
    }

    /// Ends the flight on the rollup and brings the duel back to Solana.
    fn finish(&mut self, id: u64) {
        let session = self.sessions[1].insecure_clone();
        let finish = self.finish_ix(id, &session);
        send_ix(&mut self.svm, Ephemeral, &[&session], finish, "finish_duel");
        // MagicSVM 0.3.1 leaves the delegation records open when undelegating, and
        // would send the duel back to the rollup on the next base transaction.
        let duel = duel_key(id);
        for record in [
            delegation_record_pda_from_delegated_account(&duel),
            delegation_metadata_pda_from_delegated_account(&duel),
        ] {
            self.svm
                .set_account(as_address(record), Default::default())
                .expect("close delegation record");
        }
        assert!(!is_delegated(&self.svm, &as_address(duel)));
        assert_eq!(self.duel(Base, id).status, DuelStatus::Finished);
    }

    /// Settles as a third party and checks every lamport went where it should:
    /// the stakes to the players, and the rent of both accounts back to the creator.
    fn settle_and_check(&mut self, id: u64) -> Outcome {
        let (creator, challenger) = (key(&self.creator), key(&self.challenger));
        let (duel, vault) = (duel_key(id), vault_key(id));
        let outcome = self.duel(Base, id).outcome;
        let rent = self.balance(&duel) + self.balance(&vault) - 2 * STAKE;
        let before = [self.balance(&creator), self.balance(&challenger)];
        let settle = self.settle_ix(id, creator, challenger);
        let stranger = self.stranger.insecure_clone();
        send_ix(&mut self.svm, Base, &[&stranger], settle.clone(), "settle_duel");
        let after = [self.balance(&creator), self.balance(&challenger)];
        let expected = match outcome {
            Outcome::Creator => [2 * STAKE, 0],
            Outcome::Challenger => [0, 2 * STAKE],
            Outcome::Tie => [STAKE, STAKE],
            Outcome::Undecided => panic!("settled without an outcome"),
        };
        assert_eq!(after[0] - before[0], expected[0] + rent, "creator's payout and rent");
        assert_eq!(after[1] - before[1], expected[1], "challenger's payout");
        assert_eq!(self.balance(&duel), 0, "duel account closed");
        assert_eq!(self.balance(&vault), 0, "vault closed");
        // Gone, so it can never be paid out twice.
        self.rejects(Base, &stranger, &[settle], "AccountNotInitialized");
        outcome
    }

    /// Sends a transaction that must be rejected, and checks why.
    fn rejects(&mut self, target: TransactionTarget, signer: &Keypair, ixs: &[Instruction], why: &str) {
        let tx = sign_tx(&[signer], ixs, self.svm.latest_blockhash_for(target));
        let failed = match self.svm.send_transaction_to(target, tx) {
            Ok(_) => panic!("expected rejection: {why}"),
            Err(failed) => failed,
        };
        let logs = failed.meta.logs.join("\n");
        assert!(logs.contains(why), "expected `{why}`, got {:?}\n{logs}", failed.err);
        self.svm.expire_blockhash_for(target);
    }
}

#[test]
fn whole_duels_pay_the_right_player() {
    let mut table = Table::new();
    let mut seen = Vec::new();
    // Several duels, so different crash points and outcomes show up.
    for id in 1..=12u64 {
        let target = 100 + 30 * (id as u32 % 4); // creator aims for 1.00x to 1.90x
        table.create(id);
        assert_eq!(table.balance(&vault_key(id)) > STAKE, true);
        table.join(id);
        let launch_at = table.duel(Ephemeral, id).launch_at;
        set_time(&mut table.svm, launch_at);

        let mut seat = 0;
        while table.tick(id, seat) {
            seat = 1 - seat; // both clients take turns asking for ticks
            let duel = table.duel(Ephemeral, id);
            if duel.cashed[0] == 0 && duel.multiplier > target {
                table.cash_out(id, 0);
            }
            // The challenger cashes out as soon as they are ahead.
            let duel = table.duel(Ephemeral, id);
            if duel.cashed[0] > 0 && duel.multiplier > duel.cashed[0] {
                table.cash_out(id, 1);
            }
            if table.duel(Ephemeral, id).status == DuelStatus::Over {
                break;
            }
        }
        let duel = table.duel(Ephemeral, id);
        assert_eq!(duel.status, DuelStatus::Over);
        let extra = table.tick_ix(id, &table.sessions[0].insecure_clone());
        let session = table.sessions[0].insecure_clone();
        table.rejects(Ephemeral, &session, &[extra], "NotFlying");

        table.finish(id);
        let outcome = table.settle_and_check(id);
        println!(
            "duel {id}: ticks {} crashed {} cashed {:?} -> {:?}",
            duel.ticks, duel.crashed, duel.cashed, outcome
        );
        seen.push(outcome);
    }
    assert!(seen.contains(&Outcome::Challenger) || seen.contains(&Outcome::Creator));
}

#[test]
fn the_rules_cannot_be_bent() {
    let mut table = Table::new();
    let creator = table.creator.insecure_clone();
    let stranger = table.stranger.insecure_clone();
    let sessions = [table.sessions[0].insecure_clone(), table.sessions[1].insecure_clone()];

    let odd_stake = table.create_ix(1, 12_345);
    table.rejects(Base, &creator, &[odd_stake], "BadStake");

    // An open duel: only its creator can cancel, and gets the stake back.
    table.create(1);
    let own = table.join_ixs(1, &creator);
    table.rejects(Base, &creator, &own, "OwnDuel");
    let cancel = |by: Pubkey| {
        ix(
            instruction::CancelDuel {},
            accounts::CancelDuel {
                creator: by,
                duel: duel_key(1),
                vault: vault_key(1),
            },
        )
    };
    table.rejects(Base, &stranger, &[cancel(key(&stranger))], "NotCreator");
    let before = table.balance(&key(&creator));
    let held = table.balance(&duel_key(1)) + table.balance(&vault_key(1));
    send_ix(&mut table.svm, Base, &[&creator], cancel(key(&creator)), "cancel_duel");
    // The stake and the rent come back; the creator only pays the 5,000-lamport fee.
    assert_eq!(table.balance(&key(&creator)) + 5_000 - before, held);
    assert!(held > STAKE);
    assert_eq!(table.balance(&duel_key(1)) + table.balance(&vault_key(1)), 0, "both accounts closed");
    let late = table.join_ixs(1, &table.challenger.insecure_clone());
    let challenger = table.challenger.insecure_clone();
    table.rejects(Base, &challenger, &late, "AccountNotInitialized");

    // A joined duel waits for its countdown.
    table.create(2);
    table.join(2);
    table.rejects(Ephemeral, &sessions[0], &[table.tick_ix(2, &sessions[0])], "NotLaunched");
    table.rejects(Ephemeral, &sessions[0], &[table.cash_out_ix(2, &sessions[0])], "NotLaunched");
    table.rejects(Ephemeral, &sessions[0], &[table.finish_ix(2, &sessions[0])], "StillFlying");
    let launch_at = table.duel(Ephemeral, 2).launch_at;
    set_time(&mut table.svm, launch_at);

    // Strangers cannot fly or cash out.
    table.rejects(Ephemeral, &stranger, &[table.tick_ix(2, &stranger)], "Unauthorized");

    // Nobody but the oracle can deliver randomness.
    let forged = ix(
        instruction::TickCallback {
            randomness: [255; 32],
            nonce: 1,
        },
        accounts::TickCallback {
            vrf_program_identity: key(&sessions[0]),
            duel: duel_key(2),
        },
    );
    let tx = sign_tx(&[&sessions[0]], &[forged], table.svm.latest_blockhash_for(Ephemeral));
    assert!(table.svm.send_transaction_to(Ephemeral, tx).is_err(), "forged randomness");
    table.svm.expire_blockhash_for(Ephemeral);
    assert_eq!(table.duel(Ephemeral, 2).ticks, 0);

    // One request at a time.
    let request = table.tick_ix(2, &sessions[1]);
    send_ix(&mut table.svm, Ephemeral, &[&sessions[1]], request.clone(), "tick");
    table.rejects(Ephemeral, &sessions[1], &[request], "TickPending");
    table.oracle_answers();

    if table.duel(Ephemeral, 2).crashed {
        println!("crashed on the first tick; cash-out checks covered by the other test");
    } else {
        table.rejects(Ephemeral, &stranger, &[table.cash_out_ix(2, &stranger)], "Unauthorized");
        // The wallet itself also works, if the session key is lost.
        // A tap seen on an older tick pays that tick's value, never below one tick.
        let cash = table.cash_out_at_ix(2, &creator, 1);
        send_ix(&mut table.svm, Ephemeral, &[&creator], cash, "cash_out");
        assert_eq!(table.duel(Ephemeral, 2).cashed[0], 107);
        table.rejects(Ephemeral, &sessions[0], &[table.cash_out_ix(2, &sessions[0])], "AlreadyCashed");
        table.rejects(Ephemeral, &sessions[1], &[table.finish_ix(2, &sessions[1])], "StillFlying");
    }

    // A flight that is never finished can be ended after the time limit.
    set_time(&mut table.svm, launch_at + MAX_FLIGHT_SECS + 1);
    table.finish(2);
    // Settling to the wrong wallets is refused.
    let steal = table.settle_ix(2, key(&stranger), key(&stranger));
    table.rejects(Base, &stranger, &[steal], "WrongPlayer");
    let outcome = table.settle_and_check(2);
    println!("time-limit duel -> {outcome:?}");
}
