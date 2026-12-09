// The trust gate: who is this agent (Verified by Concordium badge in the CIS-8004 Agent Registry),
// and has it paid (x402, exact scheme, CCD, gas sponsored by us)?
// A badge can't be borrowed: payments and signed requests must come from the badge's own agent wallet.
import { ExactConcordiumScheme as Facilitator } from "@x402/concordium/exact/facilitator";
import { toConcordiumFacilitatorSigner } from "@x402/concordium";
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import type { PaymentRequirements } from "@x402/core/types";
import { AccountAddress, verifyMessageSignature } from "@concordium/web-sdk";
import { GRPC, NETWORK, explorerTx, grpc, type Wallet } from "./chain.ts";
import { agentOf, checkBadge } from "./registry.ts";

export const BADGE_HEADER = "x-concordium-badge";
export const SIGNATURE_HEADER = "x-agent-signature";

export type Agent = { badge: string; tokenId: number; owner: string; wallet: string; name?: string };
export type BadgeResult = { ok: true; agent: Agent } | { ok: false; reason: string };

const cache = new Map<string, { at: number; r: BadgeResult }>();

// Checks a badge with the registry: valid, Active, card hash matches the chain. Cached for 5 minutes.
export async function resolveBadge(badge: string | undefined): Promise<BadgeResult> {
  if (!badge) return { ok: false, reason: "no badge: send your Verified by Concordium badge in the X-Concordium-Badge header" };
  const hit = cache.get(badge);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.r;
  let r: BadgeResult;
  try {
    const check = await checkBadge(badge);
    if (!check.badge_valid || check.token_id == null) {
      r = { ok: false, reason: `badge ${badge} is not valid in the Agent Registry${check.issues?.length ? `: ${check.issues.map((i: any) => typeof i === "string" ? i : i.message ?? JSON.stringify(i)).join("; ")}` : ""}` };
    } else {
      const a = await agentOf(check.token_id);
      r = a.status !== "Active"
        ? { ok: false, reason: `agent ${badge} is ${a.status}` }
        : { ok: true, agent: { badge, tokenId: Number(check.token_id), owner: a.owner_account, wallet: a.agent_wallet || a.owner_account } };
    }
  } catch (e) {
    return { ok: false, reason: `registry lookup failed: ${(e as Error).message}` };
  }
  cache.set(badge, { at: Date.now(), r });
  return r;
}

// Proves a message was signed by this Concordium account (wallet signMessage format).
export async function verifySigned(address: string, message: string, signatureJson: string): Promise<boolean> {
  try {
    const sig = JSON.parse(signatureJson);
    const info = await grpc().getAccountInfo(AccountAddress.fromBase58(address));
    return await verifyMessageSignature(message, sig, info);
  } catch {
    return false;
  }
}

export type Settled = { tx: string; explorer: string; payer: string; headers: Record<string, string> };
export type PayOutcome =
  | { kind: "quote"; status: 402; headers: Record<string, string>; body: any }
  | { kind: "refused"; status: 403; body: any }
  | { kind: "settled"; settled: Settled };

export function createPayGate(sponsor: Wallet) {
  const facilitator = new Facilitator({
    signer: toConcordiumFacilitatorSigner(sponsor.address, sponsor.signer, { ...GRPC, network: NETWORK } as any),
  });

  const requirements = (payTo: string, amount: bigint): PaymentRequirements => ({
    scheme: "exact",
    network: NETWORK,
    asset: "CCD",
    amount: amount.toString(),
    payTo,
    maxTimeoutSeconds: 120,
    extra: { feePayer: sponsor.address },
  } as PaymentRequirements);

  // One step of an x402 exchange: quote if there's no payment yet, otherwise verify + settle.
  async function charge(opts: { paymentHeader?: string; payer: string; payTo: string; amount: bigint; resource: { url: string; description: string; mimeType: string } }): Promise<PayOutcome> {
    const req = requirements(opts.payTo, opts.amount);
    if (!opts.paymentHeader) {
      const pr = { x402Version: 2, error: "payment_required", resource: opts.resource, accepts: [req] };
      return { kind: "quote", status: 402, headers: { "payment-required": encodePaymentRequiredHeader(pr as any) }, body: { ...pr, mustPayFrom: opts.payer } };
    }
    let payload;
    try { payload = decodePaymentSignatureHeader(opts.paymentHeader); } catch { return { kind: "refused", status: 403, body: { error: "bad_payment_header" } }; }
    const v = await facilitator.verify(payload, req);
    if (!v.isValid) return { kind: "refused", status: 403, body: { error: "payment_invalid", reason: v.invalidReason } };
    // The payer is the verified sender of the signed transaction, not a field anyone could fill in.
    const sender = String(v.payer ?? "");
    if (sender !== opts.payer) {
      return { kind: "refused", status: 403, body: { error: "payer_not_badge_wallet", message: `This badge's agent wallet is ${opts.payer}, but the payment comes from ${sender || "an unknown account"}. A badge can't be borrowed.` } };
    }
    const s = await facilitator.settle(payload, req);
    if (!s.success) return { kind: "refused", status: 403, body: { error: "settlement_failed", reason: s.errorReason } };
    return { kind: "settled", settled: { tx: s.transaction, explorer: explorerTx(s.transaction), payer: sender, headers: { "payment-response": encodePaymentResponseHeader(s) } } };
  }

  return { charge, requirements, sponsor: sponsor.address };
}
