// Concordium Agent Registry (CIS-8004): reads through the hosted registry service,
// writes built by the service and signed locally with our own keys.
import {
  AccountTransactionType,
  CcdAmount,
  ContractAddress,
  Energy,
  Parameter,
  ReceiveName,
  TransactionExpiry,
  signTransaction,
  type AccountTransaction,
} from "@concordium/web-sdk";
import { NET_NAME, REGISTRY, grpc, type Wallet } from "./chain.ts";

export const REGISTRY_SERVICE = process.env.REGISTRY_SERVICE_URL ?? "https://agent-registry-mcp.concordium.com";

let rpcId = 0;
// Calls a tool on the hosted Agent Registry MCP server (JSON-RPC over streamable HTTP).
export async function mcp<T = any>(tool: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${REGISTRY_SERVICE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name: tool, arguments: { network: NET_NAME, ...args } } }),
  });
  const text = await res.text();
  const line = text.split("\n").find((l) => l.startsWith("data: "));
  const msg = JSON.parse(line ? line.slice(6) : text);
  if (msg.error) throw new Error(`${tool}: ${msg.error.message}`);
  const r = msg.result;
  if (r?.isError) throw new Error(`${tool}: ${r.content?.map((c: any) => c.text).join(" ")}`);
  if (r?.structuredContent) return (r.structuredContent.result ?? r.structuredContent) as T;
  const t = r?.content?.find((c: any) => c.type === "text")?.text;
  return (t ? JSON.parse(t) : r) as T;
}

export type BadgeCheck = {
  badge_valid: boolean;
  token_id?: number;
  token_address?: string;
  issues?: unknown[];
  on_chain?: { owner_account: string; status: string; agent_uri?: string; metadata_hash_hex?: string };
};

// Public REST check: is this a live "Verified by Concordium" badge?
export async function checkBadge(badge: string): Promise<BadgeCheck> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{10,60}$/.test(badge)) return { badge_valid: false, issues: ["malformed badge"] };
  const res = await fetch(`${REGISTRY_SERVICE}/v1/check-badge/${badge}?network=${NET_NAME}`);
  if (!res.ok) return { badge_valid: false, issues: [`registry said ${res.status}`] };
  return (await res.json()) as BadgeCheck;
}

export type AgentRecord = { token_id: number; token_address: string; owner_account: string; agent_wallet?: string | null; status: string; agent_uri?: string | null };

export async function agentOf(tokenId: number | string): Promise<AgentRecord> {
  return mcp<AgentRecord>("agent_of", { token_id: String(tokenId) });
}

type Built = { receive_name: string; parameter_hex: string; suggested_energy?: number };

function contractTx(sender: Wallet, built: Built, nonce: any): AccountTransaction {
  return {
    type: AccountTransactionType.Update,
    header: { sender: sender.accountAddress, nonce, expiry: TransactionExpiry.futureMinutes(5) },
    payload: {
      amount: CcdAmount.zero(),
      address: ContractAddress.create(REGISTRY.index, REGISTRY.subindex),
      receiveName: ReceiveName.fromString(built.receive_name),
      message: Parameter.fromHexString(built.parameter_hex),
      maxContractExecutionEnergy: Energy.create(BigInt(built.suggested_energy ?? 30_000)),
    },
  } as AccountTransaction;
}

// Dry-runs a registry update so a bad parameter fails here, not on chain.
export async function simulate(sender: Wallet, built: Built) {
  const client = grpc();
  const r = await client.invokeContract({
    invoker: sender.accountAddress,
    contract: ContractAddress.create(REGISTRY.index, REGISTRY.subindex),
    method: ReceiveName.fromString(built.receive_name),
    parameter: Parameter.fromHexString(built.parameter_hex),
    energy: Energy.create(BigInt(built.suggested_energy ?? 30_000)),
  });
  return r.tag === "success" ? { ok: true as const } : { ok: false as const, reason: r.reason };
}

export async function submit(sender: Wallet, built: Built) {
  const client = grpc();
  const { nonce } = await client.getNextAccountNonce(sender.accountAddress);
  const tx = contractTx(sender, built, nonce);
  const sig = await signTransaction(tx, sender.signer);
  const hash = await client.sendAccountTransaction(tx, sig);
  const summary: any = await client.waitForTransactionFinalization(hash, 120_000);
  const hex = Buffer.from(hash.buffer).toString("hex");
  if (summary.summary?.transactionType === "failed") throw new Error(`transaction ${hex} rejected: ${JSON.stringify(summary.summary.rejectReason)}`);
  return { hash: hex, summary: summary.summary };
}
