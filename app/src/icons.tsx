import type { ReactNode } from "react";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const Close = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const Sun = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icon>
);
export const Moon = () => (
  <Icon>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
  </Icon>
);

export const SoundOn = () => (
  <Icon>
    <path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </Icon>
);
export const SoundOff = () => (
  <Icon>
    <path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" />
  </Icon>
);

/** The logo: the rocket, climbing. index.html has the same drawing as the tab icon. */
export const Logo = () => (
  <svg className="logo" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#14f195" />
    <g transform="translate(15.6 16.4) rotate(45) scale(1.06)" fill="#0b0717">
      <path d="M-3.9-2.2L-8.6 2.9V7.6L-3.4 4.6ZM3.9-2.2L8.6 2.9V7.6L3.4 4.6ZM-2.5 5.4H2.5L0 11.6Z" />
      <path d="M0-12.2C3.5-9.3 5-5.8 5-2V4.4H-5V-2C-5-5.8-3.5-9.3 0-12.2Z" />
      <circle cy="-2.9" r="2.5" fill="#14f195" />
    </g>
  </svg>
);

/** A win streak. */
export const Flame = () => (
  <Icon>
    <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.2 1.6 1 2.6 2 2.9C10.6 8.6 11 5.6 12 3z" />
  </Icon>
);

const BADGE_PATHS: Record<string, ReactNode> = {
  "first-flight": (
    <g transform="rotate(45 12 12)">
      <path d="M12 1.5c2.8 2.4 4 5.2 4 8.6V16H8v-5.9c0-3.4 1.2-6.2 4-8.6zM8 11.5l-3.5 4V19L8 17M16 11.5l3.5 4V19L16 17M12 19v3" />
      <circle cx="12" cy="9" r="1.4" />
    </g>
  ),
  "first-win": (
    <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6" />
  ),
  "double-up": <path d="M4 8l5 8M9 8l-5 8M13 9a2.5 2.5 0 0 1 5 0c0 2-5 4-5 7h5" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  nerves: <path d="M13 2L5 14h6l-1 8 8-12h-6z" />,
  photo: <path d="M5 21V4M5 4h12l-2 4 2 4H5" />,
  "close-call": <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" />,
  "hat-trick": <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.2 1.6 1 2.6 2 2.9C10.6 8.6 11 5.6 12 3z" />,
  "on-chain": <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  "high-roller": <path d="M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 18 3-18" />,
  "bot-hunter": (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </>
  ),
};

export const BadgeIcon = ({ id }: { id: string }) => <Icon>{BADGE_PATHS[id]}</Icon>;

/** The practice bots' faces: calm Cal, alert Nova, angry Rex. */
export const BotFace = ({ id }: { id: string }) => (
  <svg viewBox="0 0 32 32" width="32" height="32" className={`face ${id}`} aria-hidden="true">
    <path d="M16 7V3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="16" cy="3" r="2.2" fill="currentColor" />
    <rect x="4" y="7" width="24" height="20" rx="7" fill="currentColor" />
    <g fill="none" stroke="#0b0717" strokeWidth="2.2" strokeLinecap="round">
      {id === "cal" && (
        <>
          <path d="M9 16q2.5-3 5 0M18 16q2.5-3 5 0" />
          <path d="M12.5 21.5q3.5 2.5 7 0" />
        </>
      )}
      {id === "nova" && <path d="M13 22h6" />}
      {id === "rex" && (
        <>
          <path d="M8.5 12.5l5 2M23.5 12.5l-5 2" />
          <path d="M10.5 22l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 1 .8" />
        </>
      )}
    </g>
    {id !== "cal" && (
      <g fill="#0b0717">
        <circle cx={11.5} cy={id === "rex" ? 17 : 15.5} r="2.3" />
        <circle cx={20.5} cy={id === "rex" ? 17 : 15.5} r="2.3" />
      </g>
    )}
  </svg>
);

export const MusicOn = () => (
  <Icon>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </Icon>
);
export const MusicOff = () => (
  <Icon>
    <path d="M9 18V9M9 5l11-2v9M3 3l18 18" />
    <circle cx="6" cy="18" r="3" />
  </Icon>
);
export const Share = () => (
  <Icon>
    <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14" />
  </Icon>
);
export const Copy = () => (
  <Icon>
    <rect x="9" y="9" width="12" height="12" rx="3" />
    <path d="M15 5.5A2.5 2.5 0 0 0 12.5 3h-7A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15" />
  </Icon>
);
export const Arrow = () => (
  <Icon>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);
export const Users = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" />
  </Icon>
);
export const Bot = () => (
  <Icon>
    <rect x="4" y="8" width="16" height="12" rx="4" />
    <path d="M12 8V4M9 14h.01M15 14h.01" />
  </Icon>
);
export const Check = () => (
  <Icon>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
/** Nobody waiting: an empty orbit. */
export const Orbit = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M4.6 16.4C2.8 18.4 2 20 2.8 20.9c1.6 1.8 7.1-1.1 12.2-6.2S22.6 4.500 20.900 2.800C20 2 18.400 2.800 16.400 4.600" />
  </Icon>
);
export const External = () => (
  <Icon>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
  </Icon>
);

/** A small SOL mark for amounts. */
export const SolMark = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" className="sol-mark" aria-hidden="true">
    <path d="M5 4.2h7.4l-1.4 1.6H3.6zM3.6 7.2H11l1.4 1.6H5zM5 10.2h7.4l-1.4 1.6H3.6z" fill="currentColor" />
  </svg>
);

/** A small planet made from a wallet address, so each player is easy to tell apart.
 *  Green when it is you and purple for your rival, as everywhere in the game. */
export function Avatar({ seed, size = 32, tone }: { seed: string; size?: number; tone?: "you" | "rival" }) {
  // A hash of the address picks the colour, the tilt, the bands and the ring.
  let h = 2_166_136_261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }
  h = (h ^ (h >>> 15)) >>> 0;
  const [light, dark] = tone === "you" ? WORLDS[0] : tone === "rival" ? WORLDS[1] : WORLDS[1 + (h % 3)];
  const ringed = (h >>> 4) % 3 !== 0;
  const r = ringed ? 9 : 12;
  // A band is the slice of the disc between two heights.
  const band = (from: number, to: number) => {
    const [a, b] = [Math.sqrt(r * r - from * from), Math.sqrt(r * r - to * to)];
    return `M${-a} ${from}H${a}A${r} ${r} 0 0 1 ${b} ${to}H${-b}A${r} ${r} 0 0 1 ${-a} ${from}Z`;
  };
  const top = -r * (0.25 + ((h >>> 8) % 5) / 10);
  const low = r * (0.1 + ((h >>> 12) % 5) / 10);
  const thick = r * (0.2 + ((h >>> 16) % 4) / 14);
  return (
    <svg className="avatar" viewBox="-16 -16 32 32" width={size} height={size} aria-hidden="true">
      <g transform={`rotate(${((h >>> 20) % 9) * 8 - 32})`}>
        <circle r={r} fill={light} />
        <path d={band(top, top + thick) + band(low, low + thick * 1.2)} fill={dark} />
        {ringed && (
          <path d="M-9.500-1.200C-14 .5-15.600 2.200-15 3.200-13.800 5 -6 4.600 1.600 2.100S15.700-3 15-4.600C14.500-5.700 12-5.700 9-5" fill="none" stroke={light} strokeWidth="1.800" strokeLinecap="round" />
        )}
      </g>
    </svg>
  );
}

/** A light and a dark shade for each kind of planet. The first is yours. */
const WORLDS = [
  ["#14f195", "#0b9c63"],
  ["#b67cff", "#7b45c9"],
  ["#6ee7ff", "#2c94b3"],
  ["#a79be0", "#6a5da8"],
];
