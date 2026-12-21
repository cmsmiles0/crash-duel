# Crash Duel

**Two players. One rocket. Cash out higher than your rival before it crashes.**

A real-time, head-to-head crash game on Solana, built on MagicBlock's Ephemeral Rollups and VRF for **Solana Blitz v11**.

▶ **Play:** https://cmsmiles0.github.io/crash-duel/. It runs on Solana devnet: tap *Connect → Play as a guest* and you get free test SOL in seconds. There's also a free *Practice vs bot* mode that needs no wallet.

---

## How a duel works

1. **Stake.** Two players each lock the same stake (0.01, 0.05 or 0.1 SOL) in the duel's vault on Solana.
2. **Ride.** After a 5-second countdown, the rocket climbs 7% a tick, starting at 1.00×. On every tick, a fresh random number from MagicBlock's VRF decides whether it crashes (a 6% chance each tick).
3. **Cash out.** Tap to lock in your multiplier. Before the crash, you can watch your rival and decide whether to hold for more.
4. **Win.** The higher cash-out takes both stakes. If you ride into the crash you get nothing. If both players crash, or both cash out at the same value, each player gets their stake back.

Players can't know the crash point in advance, and neither can the app. Each tick's outcome comes from verifiable randomness, delivered on chain.

### More than one round

- **Practice bots.** Warm up for free against three rivals with their own nerve: Careful Cal cashes out early, Steady Nova plays it smart, Reckless Rex goes for the moon. They talk back, too.
- **Levels, XP and badges.** Every flight earns XP: more for wins, big cash-outs and win streaks. Climb from Cadet to Legend and collect 11 badges, from *Nerves of steel* (win after your rival cashed out first) to *To the moon* (cash out at 5× or more).
- **Built for phones.** Cash out on touch-down, not on release; buzzes on Android; fits small phones and landscape; sounds are made in the browser, so there's nothing extra to download.

## How it uses MagicBlock

| | On Solana (base layer) | On the Ephemeral Rollup |
|---|---|---|
| **When** | Before and after the flight | During the flight |
| **What** | `create_duel`, `join_duel`, `delegate_duel`, `settle_duel`, `cancel_duel` | `tick`, `tick_callback` (VRF), `cash_out`, `finish_duel` |
| **Why** | Stakes stay in a vault on Solana the whole time, and Solana pays the winner | Ticks and cash-outs in milliseconds, with no fees and no wallet popups |

- **Ephemeral Rollup:** when the second player joins, the duel account is delegated to MagicBlock's devnet validator in the same transaction. The whole flight then happens on the rollup. When it ends, `finish_duel` commits the result and undelegates the account back to Solana, where `settle_duel` pays out from the vault.
- **VRF:** `tick` asks MagicBlock's ephemeral VRF queue for randomness. The oracle answers through `tick_callback`, which only accepts the VRF program's signer and a matching nonce, so old or forged answers are rejected.
- **Session keys:** each player's wallet signs once, to stake. A throwaway key in the browser signs every rollup action after that, so a flight never stops for a wallet popup. The program only accepts the session key registered for that player in the duel, or the player's own wallet.

Measured on devnet: a tick every ~0.7 s, a cash-out confirms in ~0.5 s, and the payout lands on Solana ~3 s after the crash.

### Fair by design

- **You get the multiplier you tapped.** `cash_out` takes the value shown when the player tapped. The program records that value, capped at what the rocket has actually reached, so ticks that land while the cash-out is on its way neither help nor hurt the player.
- **Stakes can't get stuck.** If a flight is abandoned, anyone can end it after 180 seconds. A creator can cancel an unjoined duel for a full refund.
- **Payouts go to the right wallets.** `settle_duel` checks both payout accounts against the players recorded in the duel.
- **Nothing is left behind.** Settling or cancelling closes the duel and its vault, so the creator also gets back the rent they paid to open them, and a duel can never be paid out twice.

## Program

- **Devnet program:** [`4W3HFWQroaGQ4hhHubJBoo8ch5D2bJ8HR6pnnHp4GqjU`](https://explorer.solana.com/address/4W3HFWQroaGQ4hhHubJBoo8ch5D2bJ8HR6pnnHp4GqjU?cluster=devnet)
- Written with Anchor 1.0.2 and `ephemeral-rollups-sdk` 0.16.2 (features `anchor`, `vrf`).

### Tests

- `cargo test -p crash-duel` checks the rules engine: the growth curve, a crash rate of about 6%, that every flight ends, and who wins.
- `tests-magicsvm` plays whole duels on MagicBlock's simulated Solana + Ephemeral Rollup + VRF:
  - **12 complete duels:** crashes, wins for either player, and ties, with every payout and rent refund checked to the lamport.
  - **Rule checks:** each rejection the program should make, including wrong stakes, joining your own duel, forged randomness, a second tick request while one is pending, a double cash-out, a stranger signing, and paying the wrong wallets.

## Run it yourself

**The game** (Node 24):

```bash
cd app
npm install
npm run dev
```

To duel yourself on one computer, open a second window at `?player=2`.

**The program** (Linux or WSL, with Solana/Agave CLI 4.3.0 and Anchor 1.0.2):

```bash
bash scripts/build.sh    # compiles for SBPFv3 and writes the IDL into the app
bash scripts/test.sh     # rules tests, then whole duels on MagicSVM
bash scripts/deploy.sh   # deploys to devnet
```

## Project layout

```
programs/crash-duel/   the Solana program (rules in engine.rs, accounts in state.rs)
tests-magicsvm/        whole-duel tests on a simulated Solana + Ephemeral Rollup + VRF
app/                   the game (React + Vite)
  src/useDuel.ts       the duel loop: ticks, cash-outs, finishing and payout
  src/chain.ts         transactions on Solana and the rollup
  src/Flight.tsx       the rocket screen
  src/bots.ts          the practice rivals
  src/progress.ts      levels, XP and badges, kept in the browser
  src/sound.ts         sound effects, made in the browser
scripts/               build, test and deploy
```
