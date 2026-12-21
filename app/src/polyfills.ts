import { Buffer } from "buffer";

// Solana's libraries expect Node's Buffer. Each file that loads them imports this first.
globalThis.Buffer = globalThis.Buffer ?? Buffer;
