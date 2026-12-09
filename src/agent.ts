// Agent-side client: what any badged AI agent uses to hire a person through Legwork.
//   postErrand  - signs the request with the agent wallet and posts it with the badge
//   getAnswer   - waits for a person to answer, then pays them over x402 and gets the answer
import { signMessage } from "@concordium/web-sdk";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { GRPC, explorerTx, type Wallet } from "./chain.ts";
// Same header names the server reads (src/gate.ts); kept here so this file only needs chain.ts.
const BADGE_HEADER = "x-concordium-badge";
const SIGNATURE_HEADER = "x-agent-signature";

export const postMessage = (body: string, ts: number) => `legwork:post:${ts}:${body}`;

export type AgentEvent = { type: string; [k: string]: unknown };

export async function postErrand(o: { base: string; badge?: string; wallet?: Wallet; question: string; place: string; lat?: number; lng?: number; radiusKm?: number; expiresMinutes?: number; reward: bigint; onEvent?: (e: AgentEvent) => void }) {
  const emit = o.onEvent ?? (() => {});
  const body = JSON.stringify({ question: o.question, place: o.place, lat: o.lat, lng: o.lng, radiusKm: o.radiusKm, expiresMinutes: o.expiresMinutes, reward: o.reward.toString() });
  const headers: Record<string, string> = { "content-type": "application/json", "user-agent": "LegworkAgent/1.0" };
  if (o.badge) headers[BADGE_HEADER] = o.badge;
  if (o.wallet) {
    const ts = Date.now();
    const sig = await signMessage(o.wallet.accountAddress, postMessage(body, ts), o.wallet.signer);
    headers[SIGNATURE_HEADER] = JSON.stringify({ ts, signature: sig });
  }
  emit({ type: "post", question: o.question, place: o.place, reward: o.reward.toString(), badge: o.badge ?? null });
  const res = await fetch(`${o.base}/api/errands`, { method: "POST", headers, body });
  const json: any = await res.json();
  if (!res.ok) emit({ type: "refused", status: res.status, ...json });
  else emit({ type: "posted", id: json.id, url: `${o.base}/errands/${json.id}`, lat: json.lat, lng: json.lng, radiusKm: json.radiusKm, place: json.place });
  return { status: res.status, body: json };
}

export async function getAnswer(o: { base: string; badge: string; wallet: Wallet; id: number; onEvent?: (e: AgentEvent) => void }) {
  const emit = o.onEvent ?? (() => {});
  const url = `${o.base}/api/errands/${o.id}/answer`;
  const headers = { [BADGE_HEADER]: o.badge, "user-agent": "LegworkAgent/1.0" };
  let res = await fetch(url, { headers });
  if (res.status === 202) { emit({ type: "waiting", id: o.id }); return null; }
  if (res.status === 402) {
    const pr = decodePaymentRequiredHeader(res.headers.get("payment-required")!);
    const req = pr.accepts.find((a) => a.network.startsWith("ccd:") && a.scheme === "exact")!;
    emit({ type: "quote", id: o.id, amount: req.amount, payTo: req.payTo, feePayer: String((req.extra as any)?.feePayer) });
    const scheme = new ExactConcordiumScheme({ accountAddress: o.wallet.accountAddress, signer: o.wallet.signer }, { grpcUrl: `${GRPC.host}:${GRPC.port}`, useTls: true });
    const partial = await scheme.createPaymentPayload(2, req);
    const sig = encodePaymentSignatureHeader({ x402Version: 2, resource: pr.resource, accepted: req, payload: partial.payload });
    res = await fetch(url, { headers: { ...headers, "payment-signature": sig } });
    if (res.ok) {
      const s = decodePaymentResponseHeader(res.headers.get("payment-response")!);
      emit({ type: "paid", id: o.id, tx: s.transaction, explorer: explorerTx(s.transaction), amount: req.amount, to: req.payTo });
    }
  }
  const json: any = await res.json();
  if (!res.ok) { emit({ type: "refused", status: res.status, ...json }); return null; }
  emit({ type: "answer", id: o.id, answer: json.answer, hasPhoto: Boolean(json.photo), worker: json.worker });
  return json;
}
