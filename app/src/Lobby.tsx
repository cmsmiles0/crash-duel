import { memo, useEffect, useState, type CSSProperties } from "react";
import { BOTS, botById, type Bot as BotInfo, type BotId } from "./bots";
import type { DuelView } from "./chain";
import { copyText, short } from "./format";
import type { FlightRecord } from "./history";
import {
  Arrow,
  Avatar,
  BadgeIcon,
  Bot,
  BotFace,
  Check,
  Copy,
  External,
  Flame,
  Orbit,
  Share,
  SolMark,
  Users,
} from "./icons";
import { explorer, inviteLink } from "./links";
import { BADGES, levelOf, type Profile } from "./progress";
import { STAKES, START, sol, times } from "./rules";
import { sound } from "./sound";

const ago = (ms: number) => {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)} h ago`;
  return `${Math.round(mins / 1440)} d ago`;
};

/** Open duels older than this are probably abandoned, so they're not listed. */
const STALE_SECS = 2 * 60 * 60;

type Tab = "duel" | "practice";
/** The tab you last used, kept while you fly so the lobby comes back the same. */
let lastTab: Tab = "duel";

interface LobbyProps {
  profile: Profile;
  stake: number;
  onStake: (stake: number) => void;
  open: DuelView[] | null;
  me: string | null;
  /** In SOL, or null without a wallet. */
  balance: number | null;
  invite: DuelView | null;
  busy: "finding" | "creating" | "joining" | null;
  onFind: () => void;
  onCreate: () => void;
  onJoin: (id: string) => void;
  onPractice: (bot: BotId) => void;
}

const BUSY = { finding: "Finding a duel…", creating: "Opening a duel…", joining: "Joining the duel…" };

/** Pick a stake and find a rival, or warm up against a bot. */
export function LobbyPanel(p: LobbyProps) {
  const [tab, setTab] = useState(lastTab);
  const pickTab = (next: Tab) => {
    if (next === tab) return;
    lastTab = next;
    setTab(next);
    sound.select(next === "duel" ? 0 : 1);
  };
  const now = Date.now() / 1000;
  const others = (p.open ?? [])
    .filter((d) => d.players[0] !== p.me && now - d.createdAt < STALE_SECS)
    .sort((a, b) => b.createdAt - a.createdAt);
  const atStake = others.filter((d) => d.stake === p.stake).length;

  return (
    <section className="lobby-panel" aria-label="Play">
      <div className="tabs" role="tablist" aria-label="Play mode" style={{ "--i": tab === "duel" ? 0 : 1 } as CSSProperties}>
        <span className="slider" aria-hidden="true" />
        <button role="tab" aria-selected={tab === "duel"} data-sfx onClick={() => pickTab("duel")}>
          <Users /> Duel
        </button>
        <button role="tab" aria-selected={tab === "practice"} data-sfx onClick={() => pickTab("practice")}>
          <Bot /> Practice <em>Free</em>
        </button>
      </div>

      {tab === "duel" ? (
        <div className="tab-body" key="duel">
          {p.invite && p.invite.players[0] !== p.me && (
            <div className="invite">
              <Avatar seed={p.invite.players[0]} tone="rival" size={36} />
              <p>
                <b>{short(p.invite.players[0])}</b> challenged you for <b>{sol(p.invite.stake)}</b>
              </p>
              <button className="primary" data-sfx disabled={!!p.busy} onClick={() => p.onJoin(p.invite!.id)}>
                {p.busy === "joining" ? BUSY.joining : "Accept"}
              </button>
            </div>
          )}

          <div className="field">
            <div className="label">
              <span>Stake</span>
              {p.balance !== null && (
                <span>
                  Balance <b>{p.balance.toFixed(3)} SOL</b>
                </span>
              )}
            </div>
            <div
              className="stakes"
              role="group"
              aria-label="Stake"
              style={{ "--i": STAKES.indexOf(p.stake) } as CSSProperties}
            >
              <span className="slider" aria-hidden="true" />
              {STAKES.map((s, i) => (
                <button
                  key={s}
                  data-sfx
                  aria-pressed={s === p.stake}
                  aria-label={sol(s)}
                  onClick={() => {
                    sound.select(i);
                    p.onStake(s);
                  }}
                >
                  <SolMark />
                  {s / 1e9}
                </button>
              ))}
            </div>
          </div>

          <p className="prize">
            <span>Winner takes</span>
            <b key={p.stake}>{sol(p.stake * 2)}</b>
          </p>

          <button className="primary big" data-sfx disabled={!!p.busy} onClick={p.onFind}>
            {p.busy ? (
              <>
                <i className="spin" /> {BUSY[p.busy]}
              </>
            ) : (
              <>
                {atStake ? "Join a duel" : "Find a duel"} <Arrow />
              </>
            )}
          </button>
          <button className="ghost" data-sfx disabled={!!p.busy} onClick={p.onCreate}>
            <Share /> Invite a friend
          </button>

          <div className="open">
            <h3>
              Open duels {others.length > 0 && <span>{others.length}</span>}
            </h3>
            {p.open === null ? (
              <ul aria-hidden="true">
                <li className="skeleton" />
                <li className="skeleton" />
              </ul>
            ) : others.length === 0 ? (
              <p className="empty">
                <Orbit /> Nobody is waiting. Open the first duel.
              </p>
            ) : (
              <ul>
                {others.slice(0, 6).map((d) => (
                  <li key={d.id}>
                    <Avatar seed={d.players[0]} size={30} />
                    <span>
                      <b>{sol(d.stake)}</b>
                      <small>
                        {short(d.players[0])} · {ago(d.createdAt * 1000)}
                      </small>
                    </span>
                    <button className="small" data-sfx disabled={!!p.busy} onClick={() => p.onJoin(d.id)}>
                      Join
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="tab-body" key="practice">
          <p className="lead">No wallet needed. You still earn XP.</p>
          <ul className="bots">
            {BOTS.map((b) => (
              <BotCard key={b.id} bot={b} beaten={p.profile.beaten.includes(b.id)} onPlay={() => p.onPractice(b.id)} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Where a multiplier sits on a bot's scale, from 1× to 10×. */
const scale = (m: number) => Math.log(m / START) / Math.log(10);

/** A practice bot, with the range it likes to cash out in. */
function BotCard({ bot, beaten, onPlay }: { bot: BotInfo; beaten: boolean; onPlay: () => void }) {
  const [low, high] = bot.range;
  return (
    <li>
      <button className="bot" data-sfx onClick={onPlay}>
        <BotFace id={bot.id} />
        <span className="bot-main">
          <b>
            {bot.name}
            {beaten && (
              <em>
                <Check /> Beaten
              </em>
            )}
          </b>
          <small>{bot.style}</small>
          <span className="range" style={{ "--a": scale(low), "--b": scale(high) } as CSSProperties} aria-hidden="true">
            <i />
          </span>
          <small className="range-ends">
            {times(low)} to {times(high)}
          </small>
        </span>
        <Arrow />
      </button>
    </li>
  );
}

const TIPS = [
  "Each tick has a 6% chance to crash, rolled by a verifiable random function.",
  "If your rival cashes out first, one more tick is enough to beat them.",
  "Ride into the crash and you get nothing. If you both do, it's a draw.",
  "Cash out at 2× or more for the Double up badge.",
  "Win 3 duels in a row for the Hat trick badge.",
  "Cash-outs run on an Ephemeral Rollup: no fees and no pop-ups.",
];

/** Phones and tablets have a share window worth opening. On a computer, a copied link is handier. */
const canShare = !!navigator.share && matchMedia("(pointer: coarse)").matches;

/** The creator's panel until someone accepts. */
export function WaitingPanel({
  duel,
  proof,
  onCancel,
}: {
  duel: DuelView | null;
  proof?: string;
  onCancel: () => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tip, setTip] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(t);
  }, [copied]);
  useEffect(() => {
    const t = setInterval(() => setTip((n) => (n + 1) % TIPS.length), 5_000);
    return () => clearInterval(t);
  }, []);
  // A ping now and then: often at first, then rarely.
  useEffect(() => {
    let n = 0;
    sound.ping();
    const t = setInterval(() => {
      n++;
      if (n < 8 || n % 5 === 0) sound.ping();
    }, 2_600);
    return () => clearInterval(t);
  }, []);

  if (!duel) return <Busy title="Opening your duel" text="Locking your stake on Solana. Approve it in your wallet if it asks." />;

  const link = inviteLink(duel.id);
  const share = async () => {
    sound.tap();
    if (canShare) {
      await navigator.share({ title: "Crash Duel", text: `Duel me for ${sol(duel.stake)}`, url: link }).catch(() => {});
    } else {
      await copyText(link).then(() => setCopied(true), console.error);
    }
  };
  return (
    <section className="waiting-panel">
      <div className="panel-head">
        <h2>Duel open</h2>
        <span className="pot">
          Stake <b>{sol(duel.stake)}</b>
        </span>
      </div>
      <ol className="progress-steps">
        <li className="done">
          <Check />
          <b>Stake locked</b>
          <span>In the duel's vault on Solana</span>
        </li>
        <li className="now">
          <i className="spin" />
          <b>Waiting for a rival</b>
          <span>To match your stake</span>
        </li>
        <li>
          <i />
          <b>Fly</b>
          <span>On the Ephemeral Rollup</span>
        </li>
      </ol>
      <div className="field">
        <span className="label">Send this link to a friend</span>
        <div className="link">
          <code>{link.replace(/^https?:\/\//, "")}</code>
          <button className="small" data-sfx onClick={share}>
            {copied ? (
              <>
                <Check /> Copied
              </>
            ) : canShare ? (
              <>
                <Share /> Share
              </>
            ) : (
              <>
                <Copy /> Copy
              </>
            )}
          </button>
        </div>
      </div>
      <p className="tip" key={tip}>
        {TIPS[tip]}
      </p>
      <div className="last">
        <button
          className="ghost danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onCancel();
            setBusy(false);
          }}
        >
          {busy ? "Cancelling…" : "Cancel and take my stake back"}
        </button>
        {proof && (
          <a className="proof" href={explorer("tx", proof)} target="_blank" rel="noreferrer">
            See your stake on Solana <External />
          </a>
        )}
      </div>
    </section>
  );
}

/** A short wait with nothing to press. */
export const Busy = ({ title, text }: { title: string; text: string }) => (
  <section className="busy-panel">
    <i className="spin" />
    <h2>{title}</h2>
    <p>{text}</p>
  </section>
);

/** Your level, XP and record. */
function PilotCard({ profile }: { profile: Profile }) {
  const lv = levelOf(profile.xp);
  const rate = profile.played ? `${Math.round((profile.wins / profile.played) * 100)}%` : "–";
  return (
    <div className="card pilot">
      <div className="pilot-top">
        <div className="ring" style={{ "--p": lv.into / lv.span } as CSSProperties}>
          <svg viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r="32" />
            <circle cx="36" cy="36" r="32" pathLength={1} className="fill" />
          </svg>
          <b>{lv.level}</b>
        </div>
        <div>
          <h3>{lv.rank}</h3>
          <p>
            {lv.span - lv.into} XP to level {lv.level + 1}
          </p>
        </div>
      </div>
      <dl className="stats">
        <div>
          <dt>Flights</dt>
          <dd>{profile.played}</dd>
        </div>
        <div>
          <dt>Win rate</dt>
          <dd>{rate}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>
            {profile.streak >= 2 && <Flame />}
            {profile.streak}
          </dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{profile.bestCash ? times(profile.bestCash) : "–"}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Every badge, with locked ones greyed out. Tap one to see how to earn it. */
function Badges({ owned }: { owned: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const selected = BADGES.find((b) => b.id === open);
  return (
    <div className="card badges">
      <div className="card-head">
        <h3>Badges</h3>
        <span>
          {owned.length} of {BADGES.length}
        </span>
      </div>
      <ul>
        {BADGES.map((b) => {
          const got = owned.includes(b.id);
          return (
            <li key={b.id}>
              <button
                className={`badge-chip ${got ? "got" : ""}`}
                aria-label={`${b.name}${got ? "" : ", locked"}`}
                aria-pressed={open === b.id}
                data-sfx
                onClick={() => setOpen(open === b.id ? null : b.id)}
              >
                <BadgeIcon id={b.id} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="badge-about" aria-live="polite">
        {selected ? (
          <>
            <b>{selected.name}.</b> {selected.about}
          </>
        ) : (
          "Tap a badge to see how to earn it."
        )}
      </p>
    </div>
  );
}

const RESULT = { won: "Win", lost: "Loss", draw: "Draw" };
/** As many flights as fit beside the other two cards. */
const ROWS = 7;

/** Your last flights in this browser. */
function FlightLog({ flights }: { flights: FlightRecord[] }) {
  // Keeps "5 min ago" true while the page stays open.
  const [, redraw] = useState(0);
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="card log-card">
      <div className="card-head">
        <h3>Flight log</h3>
        {flights.length > 0 && <span>Last {Math.min(ROWS, flights.length)}</span>}
      </div>
      {flights.length === 0 ? (
        <p className="empty">
          <Orbit /> Your flights will land here.
        </p>
      ) : (
        <table className="flights">
          <thead>
            <tr>
              <th>Result</th>
              <th>Against</th>
              <th>You</th>
              <th>Them</th>
              <th className="crash">Crash</th>
              <th className="when">When</th>
            </tr>
          </thead>
          <tbody>
            {flights.slice(0, ROWS).map((f) => (
              <tr key={f.id}>
                <td className={f.verdict}>{RESULT[f.verdict]}</td>
                <td className="who">
                  {f.practice ? <BotFace id={f.rival} /> : <Avatar seed={f.rival} tone="rival" size={22} />}
                  {f.practice ? botById(f.rival).name.split(" ")[1] : short(f.rival)}
                </td>
                <td>{f.mine ? times(f.mine) : "–"}</td>
                <td>{f.theirs ? times(f.theirs) : "–"}</td>
                <td className="crash">{f.crashed ? times(f.peak) : "–"}</td>
                <td className="when">{ago(f.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Your progress, under the game. */
export const Dashboard = memo(function Dashboard({ profile, flights }: { profile: Profile; flights: FlightRecord[] }) {
  return (
    <section id="progress" className="dash" aria-label="Your progress">
      <PilotCard profile={profile} />
      <Badges owned={profile.badges} />
      <FlightLog flights={flights} />
    </section>
  );
});
