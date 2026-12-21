import { useCallback, useEffect, useRef, useState } from "react";
import { Arena, type ArenaMode } from "./Arena";
import type { BotId } from "./bots";
import type { DuelView } from "./chain";
import { FlightPanel } from "./Flight";
import { Footer } from "./Footer";
import { Guide } from "./Guide";
import { useFlights } from "./history";
import { Busy, Dashboard, LobbyPanel, WaitingPanel } from "./Lobby";
import { useProfile } from "./progress";
import { Result } from "./Result";
import { STAKES } from "./rules";
import { music, sound } from "./sound";
import { prefersStill, whenIdle } from "./timing";
import { TopBar } from "./TopBar";
import { useDuel, verdictFor } from "./useDuel";
import { useWallets } from "./useWallets";
import { WalletSheet } from "./WalletSheet";

const loadChain = () => import("./chain");
/** The duel in the link that opened this page, until it is taken. */
let invited = new URLSearchParams(location.search).get("duel");

function forgetInvite() {
  if (!invited) return;
  invited = null;
  const url = new URL(location.href);
  url.searchParams.delete("duel");
  history.replaceState(null, "", url);
}

/** A soft tick when the mouse moves onto a button marked for it. */
function useHoverSound() {
  useEffect(() => {
    let last: Element | null = null;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as Element).closest?.("[data-sfx]") ?? null;
      if (el && el !== last && !(el as HTMLButtonElement).disabled) sound.hover();
      last = el;
    };
    addEventListener("pointerover", over, { passive: true });
    return () => removeEventListener("pointerover", over);
  }, []);
}

/** Open duels, your balance and your invitation, read every few seconds in the lobby. */
function useLobbyData(wallet: ReturnType<typeof useWallets>["wallet"], active: boolean, onLateInvite: () => void) {
  const [open, setOpen] = useState<DuelView[] | null>(null);
  const [invite, setInvite] = useState<DuelView | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const latest = useRef(wallet);
  latest.current = wallet;
  const seen = useRef(false);

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    const chain = await loadChain().catch(() => null);
    if (!chain) return;
    const owner = latest.current;
    // Each on its own, so one failed answer never holds back the others. Unchanged
    // answers keep the old value, so nothing redraws.
    await Promise.all([
      chain.openDuels().then(
        (duels) => setOpen((was) => (JSON.stringify(was) === JSON.stringify(duels) ? was : duels)),
        () => setOpen((was) => was ?? []),
      ),
      owner &&
        chain.balanceOf(owner.publicKey).then(
          (sol) => latest.current === owner && setBalance(sol),
          () => {},
        ),
      invited &&
        chain.fetchDuel(invited).then(
          (duel) => {
            if (!invited) return;
            if (duel?.status === "open") {
              seen.current = true;
              setInvite((was) => (was?.id === duel.id ? was : duel));
            } else {
              forgetInvite();
              setInvite(null);
              if (!seen.current) onLateInvite();
            }
          },
          () => {},
        ),
    ]);
  }, [onLateInvite]);

  useEffect(() => {
    setBalance(null);
    // Wait for a quiet moment: the first read brings in the Solana libraries.
    whenIdle(refresh);
  }, [wallet, refresh]);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(refresh, 5_000);
    return () => clearInterval(id);
  }, [active, refresh]);

  return { open, invite, balance, refresh };
}

/** False for a moment after a flight ends, so the crash or the last cash-out is seen (and
 *  heard) before the verdict covers it. */
function useReveal(ended: boolean, crashed: boolean) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!ended) return setRevealed(false);
    const t = setTimeout(() => setRevealed(true), prefersStill() ? 400 : crashed ? 1_400 : 1_000);
    return () => clearTimeout(t);
  }, [ended, crashed]);
  return ended && revealed;
}

export default function App() {
  const wallets = useWallets();
  const { wallet, Online } = wallets;
  const duel = useDuel(wallet);
  const { phase, view, error, clearError } = duel;
  const me = wallet?.publicKey.toBase58() ?? null;

  const [stake, setStake] = useState(STAKES[0]);
  const [finding, setFinding] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const profile = useProfile();
  const flights = useFlights();
  useHoverSound();

  const inLobby = phase === "lobby" || phase === "creating" || phase === "joining";
  const lateInvite = useCallback(() => setToast("That duel is no longer open. Find another one here."), []);
  const { open, invite, balance, refresh } = useLobbyData(wallet, inLobby, lateInvite);
  useEffect(() => {
    if (phase === "done") refresh();
  }, [phase, refresh]);

  // Messages: a problem stays a little longer than good news. A tap closes either.
  const message = error ?? toast;
  const dismiss = useCallback(() => {
    clearError();
    setToast(null);
  }, [clearError]);
  useEffect(() => {
    if (!message) return;
    if (error) sound.error();
    else sound.notify();
    const timer = setTimeout(dismiss, error ? 9_000 : 6_000);
    return () => clearTimeout(timer);
  }, [message, error, dismiss]);

  // The music follows the game: calm in the lobby, driving in flight, quiet while
  // the result plays, then back to the lobby.
  useEffect(() => {
    if (phase === "flying") music.set("flight");
    else if (phase === "landing" || phase === "done") {
      music.set(null);
      const t = setTimeout(() => music.set("lobby"), 4_000);
      return () => clearTimeout(t);
    } else music.set("lobby");
  }, [phase]);

  const openSheet = useCallback(() => {
    setSheet(true); // first, so nothing about sound can keep the window shut
    sound.whoosh();
  }, []);
  const closeSheet = useCallback(() => setSheet(false), []);
  const funded = useCallback(async () => {
    await refresh();
    setToast("Test SOL received. You're ready to duel.");
  }, [refresh]);
  /** Runs an action that needs a wallet, or opens the wallet sheet first. */
  const withWallet = (action: () => void) => () => (wallet ? action() : openSheet());

  const find = withWallet(async () => {
    if (finding) return;
    setFinding(true);
    try {
      const chain = await loadChain();
      // Join the newest duel at this stake, if its creator is likely still there.
      const fresh = Date.now() / 1000 - 30 * 60;
      const waiting = (await chain.openDuels().catch(() => open ?? []))
        .filter((d) => d.stake === stake && d.players[0] !== me && d.createdAt > fresh)
        .sort((a, b) => b.createdAt - a.createdAt);
      if (waiting.length) await duel.join(waiting[0].id);
      else await duel.create(stake);
    } catch {
      setToast("Connection lost. Check your internet and try again.");
    } finally {
      setFinding(false);
    }
  });

  const cancel = async () => {
    if (!(await duel.cancel())) return;
    setToast("Duel cancelled. Your stake is back in your wallet.");
    refresh();
  };

  const again = () => {
    const bot = duel.practice ? (view?.players[1] as BotId | undefined) : undefined;
    duel.leave();
    if (bot) duel.startPractice(bot);
    else find();
  };

  const lastPhase = useRef(phase);
  useEffect(() => {
    const was = lastPhase.current;
    lastPhase.current = phase;
    if (was === phase) return;
    if (phase === "flying") forgetInvite();
    // A rival joined: a fanfare, and a nudge in the tab title if this tab is hidden.
    if (was === "waiting" && phase === "flying") {
      sound.matched();
      if (document.hidden) {
        const title = document.title;
        document.title = "Rival found! Your duel is starting";
        document.addEventListener("visibilitychange", () => (document.title = title), { once: true });
      }
    }
    // A flight, and the lobby after it, start with the arena in full view.
    if ((phase === "flying" || phase === "lobby") && scrollY > 8) scrollTo({ top: 0, behavior: "smooth" });
  }, [phase]);

  const ended = phase === "landing" || phase === "done";
  const revealed = useReveal(ended, !!view?.crashed);
  const mode: ArenaMode = revealed ? "result" : ended || phase === "flying" ? "flight" : phase === "waiting" ? "waiting" : "idle";
  const verdict = mode === "result" && view ? verdictFor(view, duel.seat) : null;

  let panel;
  if (inLobby) {
    panel = (
      <LobbyPanel
        profile={profile}
        stake={stake}
        onStake={setStake}
        open={open}
        me={me}
        balance={wallet ? balance : null}
        invite={invite}
        busy={phase === "lobby" ? (finding ? "finding" : null) : phase}
        onFind={find}
        onCreate={withWallet(() => duel.create(stake))}
        onJoin={(id) => withWallet(() => duel.join(id))()}
        onPractice={duel.startPractice}
      />
    );
  } else if (phase === "waiting") {
    panel = <WaitingPanel duel={view} proof={duel.proof.stake} onCancel={cancel} />;
  } else if (!view) {
    panel = <Busy title="Joining the duel" text="Moving it to the Ephemeral Rollup for take-off." />;
  } else if (mode === "flight") {
    panel = (
      <FlightPanel
        view={view}
        seat={duel.seat}
        practice={duel.practice}
        cashing={duel.cashing}
        me={me}
        onCashOut={duel.cashOut}
      />
    );
  } else {
    panel = (
      <Result
        view={view}
        seat={duel.seat}
        practice={duel.practice}
        paid={phase === "done"}
        proof={duel.proof}
        onAgain={again}
        onLobby={duel.leave}
      />
    );
  }
  const panelKey = inLobby ? "lobby" : phase === "waiting" ? "waiting" : `${mode}-${view?.id ?? ""}`;

  return (
    <>
      <TopBar wallets={wallets} balance={balance} onWallet={openSheet} />

      <main id="play" className={`console ${mode}`}>
        <Arena
          mode={mode}
          view={view}
          seat={duel.seat}
          practice={duel.practice}
          me={me}
          verdict={verdict}
          stake={view?.stake ?? stake}
        />
        <aside className="side">
          <div className="panel" key={panelKey}>
            {panel}
          </div>
        </aside>
      </main>

      <Dashboard profile={profile} flights={flights} />
      <Guide />
      <Footer />

      {message && (
        <button className={error ? "toast problem" : "toast"} role="status" onClick={dismiss}>
          {message}
        </button>
      )}
      <WalletSheet open={sheet} onClose={closeSheet} wallets={wallets} balance={balance} onFunded={funded} />
      {Online && <Online onChange={wallets.setConnected} onError={setToast} />}
    </>
  );
}
