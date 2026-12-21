// Finds browser and phone wallets. Loaded after the page is on screen.
import "./polyfills";
import { useEffect } from "react";
import {
  ConnectionProvider,
  WalletProvider,
  useWallet,
} from "@solana/wallet-adapter-react";
import { WalletReadyState, type Adapter } from "@solana/wallet-adapter-base";
import { base, type Wallet } from "./chain";

export interface WalletOption {
  name: string;
  icon: string;
  connect: () => void;
}

export interface Connected {
  wallet: Wallet | null;
  /** The wallet app in use, such as Phantom. */
  name: string | null;
  icon: string | null;
  options: WalletOption[];
  disconnect: () => void;
}

interface Props {
  onChange: (connected: Connected) => void;
  onError: (message: string) => void;
}

// No adapters listed: Phantom, Solflare and others announce themselves.
const ADAPTERS: Adapter[] = [];

function Bridge({ onChange }: Pick<Props, "onChange">) {
  const { wallets, wallet: chosen, publicKey, signTransaction, select, disconnect } = useWallet();
  useEffect(() => {
    onChange({
      wallet: publicKey && signTransaction ? { publicKey, signTransaction } : null,
      name: publicKey ? (chosen?.adapter.name ?? null) : null,
      icon: publicKey ? (chosen?.adapter.icon ?? null) : null,
      options: wallets
        .filter(
          (w) =>
            w.readyState === WalletReadyState.Installed ||
            w.readyState === WalletReadyState.Loadable,
        )
        .map(({ adapter }) => ({
          // Android's link to any installed wallet app.
          name:
            adapter.name === "Mobile Wallet Adapter"
              ? "Wallet app on this phone"
              : adapter.name,
          icon: adapter.icon,
          // Selecting a wallet also connects it, because autoConnect is on. One already selected
          // but not connected, after a visit cut short, would ignore that, so ask it directly.
          connect: () => {
            if (adapter === chosen?.adapter) adapter.connect().catch(console.error);
            else select(adapter.name);
          },
        })),
      disconnect: () => void disconnect().catch(console.error),
    });
  }, [onChange, wallets, chosen, publicKey, signTransaction, select, disconnect]);
  return null;
}

export default function Online({ onChange, onError }: Props) {
  return (
    <ConnectionProvider endpoint={base.rpcEndpoint}>
      <WalletProvider
        wallets={ADAPTERS}
        autoConnect
        onError={(error) =>
          onError(error.message || "The wallet did not connect. Please try again.")
        }
      >
        <Bridge onChange={onChange} />
      </WalletProvider>
    </ConnectionProvider>
  );
}
