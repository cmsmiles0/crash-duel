// The end of the page: as you scroll, two rockets leave the top of the arc, one for Solana and
// one for MagicBlock, the two networks every duel uses.
import { memo, useEffect, useState, type CSSProperties } from "react";
import magicblockLogo from "./assets/magicblock-logo.png";
import solanaLogo from "./assets/solana-logo.png";
import { copyText } from "./format";
import { Check, Copy, External } from "./icons";
import { explorer, PROGRAM } from "./links";

const HOPS = [
  { to: "solana", path: "M340 24.5C255.5 24.5 171 75 152 176", x: 152 },
  { to: "magicblock", path: "M340 24.5C424.5 24.5 509 75 528 176", x: 528 },
];

const Partner = ({ name, logo }: { name: string; logo: string }) => (
  <span className="partner" role="img" aria-label={name} style={{ "--logo": `url(${logo})` } as CSSProperties} />
);

export const Footer = memo(function Footer() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <footer className="foot">
      <div className="powered">
        <svg className="hop" viewBox="0 0 680 190" aria-hidden="true">
          {HOPS.map(({ to, path, x }) => (
            <g key={to} className={`hop-${to}`}>
              <path className="hop-track" d={path} />
              <path className="hop-trail" d={path} pathLength="1" />
              <circle className="hop-end" cx={x} cy="176" r="8" />
              <g className="hop-rocket" style={{ offsetPath: `path("${path}")` }}>
                <g>
                  <path className="fins" d="M-3.9-2.2L-8.6 2.9V7.6L-3.4 4.6ZM3.9-2.2L8.6 2.9V7.6L3.4 4.6Z" />
                  <path className="hull" d="M0-12.2C3.5-9.3 5-5.8 5-2V4.4H-5V-2C-5-5.8-3.5-9.3 0-12.2Z" />
                  <circle fill="#0b0717" cy="-2.9" r="2.4" />
                </g>
              </g>
            </g>
          ))}
        </svg>
        <p>Powered by</p>
        <div className="partners">
          <Partner name="Solana" logo={solanaLogo} />
          <span>and</span>
          <Partner name="MagicBlock" logo={magicblockLogo} />
        </div>
      </div>

      <div className="contract">
        <a href={explorer("address", PROGRAM)} target="_blank" rel="noreferrer">
          Contract <External />
        </a>
        <button
          className="square"
          data-sfx
          aria-label="Copy the contract address"
          title={copied ? "Copied" : "Copy address"}
          onClick={() => copyText(PROGRAM).then(() => setCopied(true), console.error)}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
    </footer>
  );
});
