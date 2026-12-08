// Run the badged research crawler against any Tollhouse site.
//   node --env-file=.env scripts/crawl.ts https://tollhouse.onrender.com/articles/selling-a-sentence [maxPages]
import { loadWallet } from "../src/chain.ts";
import { crawl } from "../src/crawler.ts";

const start = process.argv[2] ?? `${process.env.PUBLIC_URL ?? "http://localhost:4021"}/articles/selling-a-sentence`;
const badge = process.env.CRAWLER_BADGE;
if (!badge) throw new Error("CRAWLER_BADGE is not set; run scripts/register.ts first");
await crawl({ start, badge, wallet: loadWallet("crawler"), maxPages: Number(process.argv[3] ?? 3), maxSpend: 100_000n });
process.exit(0);
