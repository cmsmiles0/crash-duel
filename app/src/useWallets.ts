import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
} from "react";
import type { Wallet } from "./chain";
import type { Connected } from "./Online";
import type OnlineComponent from "./Online";
import { whenIdle } from "./timing";

type OnlineProps = Parameters<typeof OnlineComponent>[0];

/** The connected wallet, or the guest one. Nothing here delays the first paint. */
export function useWallets() {
  const [Online, setOnline] = useState<ComponentType<OnlineProps> | null>(null);
  const [connected, setConnected] = useState<Connected | null>(null);
  const [guest, setGuest] = useState<Wallet | null>(null);

  useEffect(() => {
    let timer = 0;
    const load = async () => {
      try {
        const [online, { savedGuest }] = await Promise.all([import("./Online"), import("./guest")]);
        setOnline(() => online.default);
        setGuest((now) => now ?? savedGuest());
      } catch (error) {
        console.error(error);
        timer = window.setTimeout(load, 3_000);
      }
    };
    whenIdle(load);
    return () => clearTimeout(timer);
  }, []);

  const makeGuest = useCallback(async () => {
    const { createGuest } = await import("./guest");
    const wallet = createGuest();
    setGuest(wallet);
    return wallet;
  }, []);

  const wallet = connected?.wallet ?? guest;
  return useMemo(
    () => ({
      Online,
      setConnected,
      wallet,
      isGuest: !!wallet && !connected?.wallet,
      /** False until the browser's wallets have been looked for. */
      ready: !!connected,
      options: connected?.options ?? [],
      walletName: connected?.wallet ? connected.name : null,
      walletIcon: connected?.wallet ? connected.icon : null,
      disconnect: connected?.disconnect,
      makeGuest,
    }),
    [Online, connected, wallet, makeGuest],
  );
}
