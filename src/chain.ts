// Network constants and wallet loading. The only module that touches key material.
import { readFileSync } from "node:fs";
import { AccountAddress, buildAccountSigner, parseWallet } from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";
import { CONCORDIUM_MAINNET_CAIP2, CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";

const NETS = {
  testnet: {
    caip2: CONCORDIUM_TESTNET_CAIP2,
    grpc: "grpc.testnet.concordium.com",
    registry: { index: 12802n, subindex: 0n },
    cis8: { index: 12801n, subindex: 0n },
    explorer: "https://ccdexplorer.io/testnet",
    walletProxy: "https://wallet-proxy.testnet.concordium.com",
  },
  mainnet: {
    caip2: CONCORDIUM_MAINNET_CAIP2,
    grpc: "grpc.mainnet.concordium.software",
    registry: { index: 10082n, subindex: 0n },
    cis8: { index: 10081n, subindex: 0n },
    explorer: "https://ccdexplorer.io/mainnet",
    walletProxy: "https://wallet-proxy.mainnet.concordium.software",
  },
} as const;

export const NET_NAME = (process.env.CONCORDIUM_NETWORK ?? "testnet") as keyof typeof NETS;
if (!(NET_NAME in NETS)) throw new Error(`CONCORDIUM_NETWORK must be testnet or mainnet, not "${NET_NAME}"`);
const NET = NETS[NET_NAME];

export const NETWORK = NET.caip2;
export const GRPC = { host: process.env.CCD_GRPC_HOST ?? NET.grpc, port: Number(process.env.CCD_GRPC_PORT ?? 20000), useTls: true };
export const REGISTRY = NET.registry;
export const CIS8 = NET.cis8;
export const WALLET_PROXY = process.env.WALLET_PROXY_URL ?? NET.walletProxy;
export const EXPLORER = NET.explorer;
export const explorerTx = (hash: string) => `${EXPLORER}/transaction/${hash}`;
export const explorerAccount = (addr: string) => `${EXPLORER}/account/${addr}`;

export const grpc = () => new ConcordiumGRPCNodeClient(GRPC.host, GRPC.port, credentials.createSsl(), { timeout: 15_000 });

export type Wallet = { address: string; accountAddress: AccountAddress.Type; signer: ReturnType<typeof buildAccountSigner> };

// A wallet is a "Concordium Wallet for Web" export. On a host it comes in as the
// JSON itself (WALLET_<ROLE>_JSON); on a dev machine as a file path (WALLET_<ROLE>_FILE).
export function loadWallet(role: string): Wallet {
  const key = role.toUpperCase();
  const json = process.env[`WALLET_${key}_JSON`];
  const file = process.env[`WALLET_${key}_FILE`];
  if (!json && !file) throw new Error(`set WALLET_${key}_JSON or WALLET_${key}_FILE (a Concordium Wallet for Web export)`);
  const w = parseWallet(json ?? readFileSync(file!, "utf8"));
  return { address: w.value.address, accountAddress: AccountAddress.fromBase58(w.value.address), signer: buildAccountSigner(w) };
}

export function hasWallet(role: string) {
  const key = role.toUpperCase();
  return Boolean(process.env[`WALLET_${key}_JSON`] || process.env[`WALLET_${key}_FILE`]);
}
