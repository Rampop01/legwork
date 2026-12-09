// Runs against the live Concordium testnet. Nothing here settles a payment; one test needs our testnet keys and skips without them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountAddress } from "@concordium/web-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { createPayGate, resolveBadge, verifySigned } from "../src/gate.ts";
import { GRPC, hasWallet, loadWallet } from "../src/chain.ts";

// A real, valid badge on testnet registered by another project, and its accounts.
const PUBLIC_BADGE = "JyP9WHRqdgpnQ3Ut26w9b";
const ITS_WALLET = "3k3YJ4GCcNJDdp7qN4Hd9KjkE11djnJXAW25SjRGeFvn7etdBW";
const ITS_OWNER = "3atTs2xKoZ4BWBTsnDMUsm7XNaNksqU7bHxV8an8b8coWXh71K";
const PERSON = "3cv5dVkY8n2hzqU8muyDAabuiz98hrbDsLf7SWZh9kSPYGtJW3";
const SPONSOR = "4TptvmHb7wxdFDiyidcpPw8vPPaTqWyFqsyGxq2f3DBVFgamK8";

const gate = createPayGate({ address: SPONSOR, accountAddress: AccountAddress.fromBase58(SPONSOR), signer: { getSignatureCount: () => 1n, sign: async () => ({}) } as any });
const resource = { url: "https://example.test/api/errands/1/answer", description: "test", mimeType: "application/json" };

test("a missing badge is refused", async () => {
  const r = await resolveBadge(undefined);
  assert.equal(r.ok, false);
});

test("a made-up badge is refused", async () => {
  const r = await resolveBadge("NotARealBadge1234");
  assert.equal(r.ok, false);
});

test("a real badge resolves to its owner and agent wallet", async () => {
  const r = await resolveBadge(PUBLIC_BADGE);
  assert.ok(r.ok);
  assert.equal(r.agent.owner, ITS_OWNER);
  assert.equal(r.agent.wallet, ITS_WALLET);
});

test("collecting an answer quotes x402: reward to the person, gas to our sponsor", async () => {
  const out = await gate.charge({ payer: ITS_WALLET, payTo: PERSON, amount: 500_000n, resource });
  assert.equal(out.kind, "quote");
  const pr = decodePaymentRequiredHeader((out as any).headers["payment-required"]);
  const a = pr.accepts[0];
  assert.equal(pr.x402Version, 2);
  assert.equal(a.scheme, "exact");
  assert.equal(a.asset, "CCD");
  assert.equal(a.amount, "500000");
  assert.equal(a.payTo, PERSON);
  assert.equal((a.extra as any).feePayer, SPONSOR);
});

test("a made-up payment is refused before anything settles", async () => {
  const quote = await gate.charge({ payer: ITS_WALLET, payTo: PERSON, amount: 500_000n, resource });
  const accepted = decodePaymentRequiredHeader((quote as any).headers["payment-required"]).accepts[0];
  const sig = encodePaymentSignatureHeader({ x402Version: 2, accepted, payload: { sender: ITS_WALLET, signedTransaction: {} } } as any);
  const out = await gate.charge({ paymentHeader: sig, payer: ITS_WALLET, payTo: PERSON, amount: 500_000n, resource });
  assert.equal(out.kind, "refused");
  assert.equal((out as any).body.error, "payment_invalid");
});

// Needs our testnet keys (.env): the owner signs a genuine payment for the agent's errand. It must be refused.
test("a genuinely signed payment from a wallet other than the badge's agent wallet is refused", { skip: !hasWallet("owner") || !hasWallet("sponsor") || !hasWallet("agent") }, async () => {
  const owner = loadWallet("owner"), agent = loadWallet("agent");
  const real = createPayGate(loadWallet("sponsor"));
  const quote = await real.charge({ payer: agent.address, payTo: PERSON, amount: 100_000n, resource });
  const pr = decodePaymentRequiredHeader((quote as any).headers["payment-required"]);
  const scheme = new ExactConcordiumScheme({ accountAddress: owner.accountAddress, signer: owner.signer }, { grpcUrl: `${GRPC.host}:${GRPC.port}`, useTls: true } as any);
  const partial = await scheme.createPaymentPayload(2, pr.accepts[0]);
  const sig = encodePaymentSignatureHeader({ x402Version: 2, resource: pr.resource, accepted: pr.accepts[0], payload: partial.payload } as any);
  const out = await real.charge({ paymentHeader: sig, payer: agent.address, payTo: PERSON, amount: 100_000n, resource });
  assert.equal(out.kind, "refused");
  assert.equal((out as any).body.error, "payer_not_badge_wallet");
});

test("a forged signature does not verify", async () => {
  assert.equal(await verifySigned(ITS_WALLET, "legwork:post:1:{}", JSON.stringify({ 0: { 0: "00".repeat(64) } })), false);
});
