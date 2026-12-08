// The crawler agent: a badged AI agent that reads a Tollhouse site and pays per page over x402.
// It signs each payment as sender only; the site's sponsor pays the network fee.
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { GRPC, explorerTx, type Wallet } from "./chain.ts";
import { BADGE_HEADER } from "./tollhouse.ts";

export type CrawlEvent =
  | { type: "request"; url: string }
  | { type: "blocked"; url: string; status: number; body: any }
  | { type: "quote"; url: string; amount: string; payTo: string; feePayer: string }
  | { type: "paid"; url: string; tx: string; explorer: string; amount: string }
  | { type: "page"; url: string; title: string; bytes: number }
  | { type: "skip"; url: string; reason: string }
  | { type: "done"; pages: number; spent: string };

export type CrawlOptions = {
  start: string;
  badge?: string;            // leave out to act like an unverified scraper
  wallet?: Wallet;           // the agent wallet bound to the badge
  maxPages?: number;
  maxSpend?: bigint;         // budget in microCCD
  userAgent?: string;
  onEvent?: (e: CrawlEvent) => void;
};

export async function crawl(o: CrawlOptions) {
  const emit = o.onEvent ?? ((e) => console.log(JSON.stringify(e)));
  const maxPages = o.maxPages ?? 5;
  const budget = o.maxSpend ?? 1_000_000n;
  const scheme = o.wallet
    ? new ExactConcordiumScheme({ accountAddress: o.wallet.accountAddress, signer: o.wallet.signer }, { grpcUrl: `${GRPC.host}:${GRPC.port}`, useTls: true })
    : null;
  const origin = new URL(o.start).origin;
  const queue = [o.start];
  const seen = new Set<string>();
  let spent = 0n;
  let pages = 0;

  const baseHeaders: Record<string, string> = {
    "user-agent": o.userAgent ?? "TollhouseCrawler/1.0 (+https://github.com/Rampop01/tollhouse)",
    accept: "text/markdown",
  };
  if (o.badge) baseHeaders[BADGE_HEADER] = o.badge;

  while (queue.length && pages < maxPages) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    emit({ type: "request", url });

    let res = await fetch(url, { headers: baseHeaders });

    if (res.status === 402) {
      const header = res.headers.get("payment-required");
      if (!header || !scheme) {
        emit({ type: "blocked", url, status: 402, body: await res.json().catch(() => null) });
        continue;
      }
      const required = decodePaymentRequiredHeader(header);
      const req = required.accepts.find((a) => a.network.startsWith("ccd:") && a.scheme === "exact");
      if (!req) { emit({ type: "skip", url, reason: "no Concordium payment option" }); continue; }
      const amount = BigInt(req.amount);
      if (spent + amount > budget) { emit({ type: "skip", url, reason: `over budget (${spent + amount} > ${budget} microCCD)` }); break; }
      emit({ type: "quote", url, amount: req.amount, payTo: req.payTo, feePayer: String((req.extra as any)?.feePayer) });

      const partial = await scheme.createPaymentPayload(2, req);
      const signature = encodePaymentSignatureHeader({ x402Version: 2, resource: required.resource, accepted: req, payload: partial.payload });
      res = await fetch(url, { headers: { ...baseHeaders, "payment-signature": signature } });
      if (res.ok) {
        const settle = decodePaymentResponseHeader(res.headers.get("payment-response")!);
        spent += amount;
        emit({ type: "paid", url, tx: settle.transaction, explorer: explorerTx(settle.transaction), amount: req.amount });
      }
    }

    if (!res.ok) {
      emit({ type: "blocked", url, status: res.status, body: await res.json().catch(() => null) });
      continue;
    }

    const text = await res.text();
    pages++;
    const title = text.match(/^#\s+(.+)$/m)?.[1] ?? url;
    emit({ type: "page", url, title, bytes: text.length });
    for (const m of text.matchAll(/\]\((\/[^)\s]+)\)/g)) {
      const next = origin + m[1];
      if (!seen.has(next) && next.startsWith(`${origin}/articles/`)) queue.push(next);
    }
  }

  emit({ type: "done", pages, spent: spent.toString() });
  return { pages, spent };
}
