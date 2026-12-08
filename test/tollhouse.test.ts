// Runs against the live Concordium testnet Agent Registry. No keys needed: these paths stop before settlement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountAddress } from "@concordium/web-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { createTollhouse } from "../src/tollhouse.ts";

// A real, valid badge on testnet registered by another project, and its agent wallet.
const PUBLIC_BADGE = "JyP9WHRqdgpnQ3Ut26w9b";
const ITS_WALLET = "3k3YJ4GCcNJDdp7qN4Hd9KjkE11djnJXAW25SjRGeFvn7etdBW";
const PUBLISHER = "3atTs2xKoZ4BWBTsnDMUsm7XNaNksqU7bHxV8an8b8coWXh71K";
const SPONSOR = "4TptvmHb7wxdFDiyidcpPw8vPPaTqWyFqsyGxq2f3DBVFgamK8";

const sponsor = { address: SPONSOR, accountAddress: AccountAddress.fromBase58(SPONSOR), signer: { getSignatureCount: () => 1n, sign: async () => ({}) } as any };
const toll = createTollhouse({ policy: { pricePerPage: 10_000n, payTo: PUBLISHER }, sponsor, publicUrl: "https://example.test" });
const req = (headers: Record<string, string>) => ({ path: "/articles/x", url: "https://example.test/articles/x", headers });

test("people read free", async () => {
  const d = await toll.decide(req({ "user-agent": "Mozilla/5.0 (Macintosh) Safari/605" }));
  assert.equal(d.kind, "human");
});

test("an AI crawler without a badge is refused", async () => {
  const d = await toll.decide(req({ "user-agent": "GPTBot/1.2" }));
  assert.equal(d.kind, "deny");
  assert.equal((d as any).body.error, "badge_required");
});

test("a made-up badge is refused", async () => {
  const d = await toll.decide(req({ "user-agent": "GPTBot/1.2", "x-concordium-badge": "NotARealBadge1234" }));
  assert.equal(d.kind, "deny");
  assert.equal((d as any).body.error, "badge_rejected");
});

test("a valid badge gets an x402 quote naming the publisher and the gas sponsor", async () => {
  const d = await toll.decide(req({ "x-concordium-badge": PUBLIC_BADGE }));
  assert.equal(d.kind, "pay");
  const pr = decodePaymentRequiredHeader((d as any).headers["payment-required"]);
  assert.equal(pr.x402Version, 2);
  const a = pr.accepts[0];
  assert.equal(a.scheme, "exact");
  assert.equal(a.asset, "CCD");
  assert.equal(a.amount, "10000");
  assert.equal(a.payTo, PUBLISHER);
  assert.equal((a.extra as any).feePayer, SPONSOR);
  assert.equal((d as any).body.agent.mustPayFrom, ITS_WALLET);
});

test("a borrowed badge is refused when the payment comes from another wallet", async () => {
  const quote = await toll.decide(req({ "x-concordium-badge": PUBLIC_BADGE }));
  const accepted = decodePaymentRequiredHeader((quote as any).headers["payment-required"]).accepts[0];
  const sig = encodePaymentSignatureHeader({ x402Version: 2, accepted, payload: { sender: PUBLISHER, signedTransaction: {} } });
  const d = await toll.decide(req({ "x-concordium-badge": PUBLIC_BADGE, "payment-signature": sig }));
  assert.equal(d.kind, "deny");
  assert.equal((d as any).body.error, "payer_not_badge_wallet");
});
