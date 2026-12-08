// Tollhouse: pay-per-crawl for websites.
// Humans read free. AI crawlers must show a "Verified by Concordium" badge from the
// Agent Registry and pay per page over x402 (sponsored, so the crawler pays no gas).
// The account that pays must be the badge's own agent wallet, so a badge can't be borrowed.
import { ExactConcordiumScheme as Facilitator } from "@x402/concordium/exact/facilitator";
import { toConcordiumFacilitatorSigner } from "@x402/concordium";
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import type { PaymentRequirements } from "@x402/core/types";
import { GRPC, NETWORK, explorerTx, type Wallet } from "./chain.ts";
import { agentOf, checkBadge } from "./registry.ts";

export const BADGE_HEADER = "x-concordium-badge";

// Self-identifying AI crawlers. Anything sending a badge or an x402 header is treated as an agent too.
const AI_BOTS = /GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|CCBot|PerplexityBot|Google-Extended|Bytespider|Amazonbot|Applebot-Extended|meta-externalagent|cohere-ai|Diffbot|YouBot|Timpibot|TollhouseCrawler|python-requests|curl|node-fetch|undici|axios|Go-http-client|Scrapy/i;

export type Policy = { pricePerPage: bigint; payTo: string; description?: string };

export type Receipt = {
  at: string;
  path: string;
  badge: string;
  tokenId: number;
  owner: string;
  payer: string;
  amount: string;
  tx: string;
  explorer: string;
};

export type Decision =
  | { kind: "human" }
  | { kind: "deny"; status: 403; body: unknown; headers: Record<string, string> }
  | { kind: "pay"; status: 402; body: unknown; headers: Record<string, string> }
  | { kind: "paid"; receipt: Receipt; headers: Record<string, string> };

type Req = { path: string; url: string; headers: Record<string, string | string[] | undefined> };

const h = (req: Req, name: string) => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

export function isAgent(req: Req) {
  return Boolean(h(req, BADGE_HEADER) || h(req, "payment-signature") || AI_BOTS.test(h(req, "user-agent") ?? ""));
}

type BadgeInfo = { ok: true; badge: string; tokenId: number; owner: string; wallet: string } | { ok: false; reason: string };
const badgeCache = new Map<string, { at: number; info: BadgeInfo }>();

async function resolveBadge(badge: string): Promise<BadgeInfo> {
  const hit = badgeCache.get(badge);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.info;
  let info: BadgeInfo;
  try {
    const check = await checkBadge(badge);
    if (!check.badge_valid || check.token_id == null) {
      info = { ok: false, reason: `badge is not valid: ${JSON.stringify(check.issues ?? [])}` };
    } else {
      const agent = await agentOf(check.token_id);
      info = agent.status !== "Active"
        ? { ok: false, reason: `agent status is ${agent.status}` }
        : { ok: true, badge, tokenId: Number(check.token_id), owner: agent.owner_account, wallet: agent.agent_wallet || agent.owner_account };
    }
  } catch (e) {
    return { ok: false, reason: `registry lookup failed: ${(e as Error).message}` };
  }
  badgeCache.set(badge, { at: Date.now(), info });
  return info;
}

export function createTollhouse(opts: { policy: Policy; sponsor: Wallet; publicUrl: string; onReceipt?: (r: Receipt) => void | Promise<void> }) {
  const { policy, sponsor, publicUrl } = opts;
  const facilitator = new Facilitator({
    signer: toConcordiumFacilitatorSigner(sponsor.address, sponsor.signer, { ...GRPC, network: NETWORK } as any),
  });

  const requirementsFor = (): PaymentRequirements => ({
    scheme: "exact",
    network: NETWORK,
    asset: "CCD",
    amount: policy.pricePerPage.toString(),
    payTo: policy.payTo,
    maxTimeoutSeconds: 120,
    extra: { feePayer: sponsor.address },
  } as PaymentRequirements);

  const policyHeader = `price=${policy.pricePerPage} microCCD; asset=CCD; network=${NETWORK}; badge=required; terms=${publicUrl}/.well-known/tollhouse.json`;

  async function decide(req: Req): Promise<Decision> {
    if (!isAgent(req)) return { kind: "human" };
    const base = { "tollhouse-policy": policyHeader };
    const badge = h(req, BADGE_HEADER)?.trim();

    if (!badge) {
      return {
        kind: "deny", status: 403, headers: base,
        body: {
          error: "badge_required",
          message: "This site lets AI agents read for a small fee, but only agents backed by a verified human. Register your agent in the Concordium Agent Registry and send its badge in the X-Concordium-Badge header.",
          register: "https://agent-registry.concordium.com",
          terms: `${publicUrl}/.well-known/tollhouse.json`,
        },
      };
    }

    const info = await resolveBadge(badge);
    if (!info.ok) {
      return { kind: "deny", status: 403, headers: base, body: { error: "badge_rejected", message: info.reason, badge } };
    }

    const resource = { url: `${publicUrl}${req.path}`, description: policy.description ?? `Page ${req.path}`, mimeType: "text/markdown" };
    const requirements = requirementsFor();
    const sig = h(req, "payment-signature");

    if (!sig) {
      const paymentRequired = { x402Version: 2, error: "payment_required", resource, accepts: [requirements] };
      return {
        kind: "pay", status: 402,
        headers: { ...base, "payment-required": encodePaymentRequiredHeader(paymentRequired as any) },
        body: { ...paymentRequired, agent: { badge, tokenId: info.tokenId, owner: info.owner, mustPayFrom: info.wallet } },
      };
    }

    let payload;
    try {
      payload = decodePaymentSignatureHeader(sig);
    } catch {
      return { kind: "deny", status: 403, headers: base, body: { error: "bad_payment_header" } };
    }
    const payer = String((payload.payload as any)?.sender ?? "");
    if (payer !== info.wallet) {
      return {
        kind: "deny", status: 403, headers: base,
        body: { error: "payer_not_badge_wallet", message: `Badge ${badge} belongs to agent wallet ${info.wallet}, but this payment comes from ${payer}. The badged agent must pay from its own wallet.` },
      };
    }

    const verified = await facilitator.verify(payload, requirements);
    if (!verified.isValid) {
      return { kind: "deny", status: 403, headers: base, body: { error: "payment_invalid", reason: verified.invalidReason } };
    }
    const settled = await facilitator.settle(payload, requirements);
    if (!settled.success) {
      return { kind: "deny", status: 403, headers: base, body: { error: "settlement_failed", reason: settled.errorReason } };
    }

    const receipt: Receipt = {
      at: new Date().toISOString(),
      path: req.path,
      badge,
      tokenId: info.tokenId,
      owner: info.owner,
      payer,
      amount: requirements.amount,
      tx: settled.transaction,
      explorer: explorerTx(settled.transaction),
    };
    await opts.onReceipt?.(receipt);
    return {
      kind: "paid", receipt,
      headers: { ...base, "payment-response": encodePaymentResponseHeader(settled), "tollhouse-receipt": receipt.explorer },
    };
  }

  return { decide, requirementsFor, policyHeader };
}
