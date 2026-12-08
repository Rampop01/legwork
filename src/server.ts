import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { AccountAddress } from "@concordium/web-sdk";
import { NETWORK, NET_NAME, REGISTRY, WALLET_PROXY, explorerAccount, hasWallet, loadWallet } from "./chain.ts";
import { ARTICLES, PUBLICATION, bySlug, toMarkdown } from "./content.ts";
import { crawl, type CrawlEvent } from "./crawler.ts";
import { initStore, listReceipts, saveReceipt, totals } from "./store.ts";
import { createTollhouse } from "./tollhouse.ts";
import { page, articleHtml, homeHtml, dashboardHtml } from "./views.ts";

const PORT = Number(process.env.PORT ?? 4021);
const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/$/, "");
const PRICE = BigInt(process.env.PRICE_MICROCCD ?? 10_000); // 0.01 CCD a page
// Preview mode: with no keys configured, the site and dashboard still run so you can look around;
// paid reads can't settle until the sponsor wallet is set.
const PREVIEW = !hasWallet("sponsor");
const PUBLISHER = process.env.PUBLISHER_ADDRESS ?? (PREVIEW ? "3atTs2xKoZ4BWBTsnDMUsm7XNaNksqU7bHxV8an8b8coWXh71K" : undefined);
const CRAWLER_BADGE = process.env.CRAWLER_BADGE;
const CRAWLER_TOKEN = process.env.CRAWLER_TOKEN_ID;
const BORROWED_BADGE = process.env.BORROWED_BADGE ?? "JyP9WHRqdgpnQ3Ut26w9b"; // someone else's real badge, for the "borrowed badge" demo
if (!PUBLISHER) throw new Error("PUBLISHER_ADDRESS is required");

const PREVIEW_SPONSOR = "4TptvmHb7wxdFDiyidcpPw8vPPaTqWyFqsyGxq2f3DBVFgamK8";
const sponsor = PREVIEW
  ? { address: PREVIEW_SPONSOR, accountAddress: AccountAddress.fromBase58(PREVIEW_SPONSOR), signer: { getSignatureCount: () => 1n, sign: async () => ({}) } as any }
  : loadWallet("sponsor");
const crawlerWallet = hasWallet("crawler") ? loadWallet("crawler") : null;

const toll = createTollhouse({
  policy: { pricePerPage: PRICE, payTo: PUBLISHER, description: `${PUBLICATION.name} article` },
  sponsor,
  publicUrl: PUBLIC_URL,
  onReceipt: saveReceipt,
});

const terms = () => ({
  tollhouse: "1",
  publisher: PUBLICATION.name,
  humans: "free",
  agents: {
    badge: { required: true, header: "X-Concordium-Badge", registry: `${NETWORK}:${REGISTRY.index}.${REGISTRY.subindex}`, standard: "CIS-8004", register: "https://agent-registry.concordium.com" },
    payment: { protocol: "x402", version: 2, scheme: "exact", network: NETWORK, asset: "CCD", pricePerPage: PRICE.toString(), unit: "microCCD", payTo: PUBLISHER, gas: "sponsored by the publisher", feePayer: sponsor.address },
    rule: "The payment must come from the badge's registered agent wallet.",
  },
  paths: { tolled: ["/articles/*"], free: ["/", "/robots.txt", "/.well-known/tollhouse.json"] },
});

async function balance(addr: string) {
  try {
    const r = await fetch(`${WALLET_PROXY}/v0/accBalance/${addr}`);
    const j: any = await r.json();
    return String(j.finalizedBalance?.accountAmount ?? "0");
  } catch { return null; }
}

function send(res: ServerResponse, status: number, body: string, type: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", ...headers });
  res.end(body);
}
const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) =>
  send(res, status, JSON.stringify(body, null, 2), "application/json", headers);

// One live demo at a time, so a stranger refreshing the page can't drain the demo wallets.
let demoBusy = false;
let demoLast = 0;

async function demo(req: IncomingMessage, res: ServerResponse, mode: string) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
  const emit = (e: CrawlEvent | { type: string; [k: string]: unknown }) => res.write(`data: ${JSON.stringify(e)}\n\n`);
  if (demoBusy || Date.now() - demoLast < 8_000) { emit({ type: "busy", message: "A demo run is in progress. Try again in a few seconds." }); return res.end(); }
  demoBusy = true;
  try {
    const start = `${PUBLIC_URL}/articles/selling-a-sentence`;
    if (mode === "unverified") {
      emit({ type: "info", message: "An ordinary scraper with no badge requests an article." });
      await crawl({ start, maxPages: 1, userAgent: "GPTBot/1.2", onEvent: emit });
    } else if (mode === "borrowed") {
      if (!crawlerWallet) throw new Error("crawler wallet is not configured");
      emit({ type: "info", message: `A bot shows someone else's real badge (${BORROWED_BADGE}) and tries to pay from its own wallet.` });
      await crawl({ start, maxPages: 1, badge: BORROWED_BADGE, wallet: crawlerWallet, onEvent: emit });
    } else {
      if (!crawlerWallet || !CRAWLER_BADGE) throw new Error("crawler wallet or badge is not configured");
      emit({ type: "info", message: `Our research agent (badge ${CRAWLER_BADGE}) reads up to 3 articles with a 0.05 CCD budget.` });
      await crawl({ start, maxPages: 3, maxSpend: 50_000n, badge: CRAWLER_BADGE, wallet: crawlerWallet, onEvent: emit });
    }
  } catch (e) {
    emit({ type: "error", message: (e as Error).message });
  } finally {
    demoBusy = false;
    demoLast = Date.now();
    res.end();
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", PUBLIC_URL);
  const path = url.pathname;
  try {
    if (path === "/healthz") return json(res, 200, { ok: true });
    if (path === "/robots.txt") {
      return send(res, 200, `# ${PUBLICATION.name}\n# AI agents are welcome to read for a fee. Terms: ${PUBLIC_URL}/.well-known/tollhouse.json\n# Send a Verified by Concordium badge in X-Concordium-Badge and pay per page over x402.\nUser-agent: *\nAllow: /\n`, "text/plain");
    }
    if (path === "/.well-known/tollhouse.json") return json(res, 200, terms());
    if (path === "/" ) return send(res, 200, page(PUBLICATION.name, homeHtml(ARTICLES)), "text/html; charset=utf-8");
    if (path === "/style.css") return send(res, 200, readFileSync(new URL("./style.css", import.meta.url), "utf8"), "text/css");
    if (path === "/agents/crawler-card.json" && existsSync(new URL("../registry/crawler-card.json", import.meta.url))) return send(res, 200, readFileSync(new URL("../registry/crawler-card.json", import.meta.url), "utf8"), "application/json");

    const m = path.match(/^\/articles\/([a-z0-9-]+)$/);
    if (m) {
      const a = bySlug(m[1]);
      if (!a) return send(res, 404, "Not found", "text/plain");
      const d = await toll.decide({ path, url: url.href, headers: req.headers as any });
      if (d.kind === "human") return send(res, 200, page(a.title, articleHtml(a, PRICE)), "text/html; charset=utf-8", { "tollhouse-policy": toll.policyHeader });
      if (d.kind === "paid") return send(res, 200, toMarkdown(a), "text/markdown; charset=utf-8", d.headers);
      return json(res, d.status, d.body, d.headers);
    }

    if (path === "/tollhouse") {
      return send(res, 200, page(`Tollhouse · ${PUBLICATION.name}`, dashboardHtml({ price: PRICE, publisher: PUBLISHER, sponsor: sponsor.address, badge: CRAWLER_BADGE, network: NET_NAME })), "text/html; charset=utf-8");
    }
    if (path === "/api/state") {
      const [t, receipts, pubBal, sponsorBal, crawlerBal] = await Promise.all([
        totals(), listReceipts(50), balance(PUBLISHER), balance(sponsor.address), crawlerWallet ? balance(crawlerWallet.address) : null,
      ]);
      return json(res, 200, {
        network: NET_NAME, price: PRICE.toString(), totals: t, receipts,
        accounts: {
          publisher: { address: PUBLISHER, balance: pubBal, explorer: explorerAccount(PUBLISHER) },
          sponsor: { address: sponsor.address, balance: sponsorBal, explorer: explorerAccount(sponsor.address) },
          crawler: crawlerWallet && { address: crawlerWallet.address, balance: crawlerBal, explorer: explorerAccount(crawlerWallet.address), badge: CRAWLER_BADGE, tokenId: CRAWLER_TOKEN },
        },
      });
    }
    if (path === "/api/demo") return demo(req, res, url.searchParams.get("mode") ?? "verified");

    send(res, 404, "Not found", "text/plain");
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: "internal", message: (e as Error).message });
  }
});

await initStore();
server.listen(PORT, () => console.log(`Tollhouse on ${PUBLIC_URL} (${NET_NAME})${PREVIEW ? " PREVIEW MODE: no wallets set, payments will not settle" : ""}; publisher ${PUBLISHER}; sponsor ${sponsor.address}`));
