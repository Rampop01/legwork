import { PUBLICATION, type Article } from "./content.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const ccd = (micro: bigint | string) => (Number(micro) / 1e6).toLocaleString("en", { maximumFractionDigits: 6 });

export function page(title: string, body: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="/style.css"></head><body>
<header class="mast"><a href="/" class="brand">${PUBLICATION.name}</a><nav><a href="/">Stories</a><a href="/tollhouse">For AI agents</a></nav></header>
${body}
<footer><p>Humans read free. AI agents read with a <a href="/.well-known/tollhouse.json">Tollhouse pass</a>: a Verified by Concordium badge and a few micro-CCD per page.</p></footer>
</body></html>`;
}

export function homeHtml(articles: Article[]) {
  const [lead, ...rest] = articles;
  return `<main class="home">
<p class="tagline">${PUBLICATION.tagline}</p>
<a class="lead" href="/articles/${lead.slug}"><span class="kicker">Latest</span><h1>${esc(lead.title)}</h1><p>${esc(lead.dek)}</p><span class="by">${esc(lead.author)} · ${lead.date}</span></a>
<ul class="list">${rest.map((a) => `<li><a href="/articles/${a.slug}"><h2>${esc(a.title)}</h2><p>${esc(a.dek)}</p><span class="by">${esc(a.author)} · ${a.date}</span></a></li>`).join("")}</ul>
</main>`;
}

export function articleHtml(a: Article, price: bigint) {
  const para = (p: string) => esc(p).replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, '<a href="$2">$1</a>');
  return `<main class="article"><span class="kicker">Long read</span><h1>${esc(a.title)}</h1><p class="dek">${esc(a.dek)}</p>
<p class="by">${esc(a.author)} · ${a.date}</p>
${a.body.map((p) => `<p>${para(p)}</p>`).join("\n")}
<aside class="toll-note"><strong>Reading as a human?</strong> It's free. <strong>An AI agent?</strong> This page costs ${ccd(price)} CCD, paid over x402 by an agent with a Verified by Concordium badge. <a href="/tollhouse">How it works</a></aside>
</main>`;
}

export function dashboardHtml(c: { price: bigint; publisher: string; sponsor: string; badge?: string; network: string }) {
  return `<main class="dash">
<section class="hero">
  <span class="kicker">Tollhouse · Concordium ${c.network}</span>
  <h1>AI crawlers read this site.<br>Now they pay for it, and a real person stands behind each one.</h1>
  <p>Every article on ${PUBLICATION.name} is free for people. An AI agent must show a <strong>Verified by Concordium</strong> badge from the Agent Registry and pay <strong>${ccd(c.price)} CCD a page</strong> over x402. The publisher sponsors the gas, so the agent only needs the fee. Unbadged bots are turned away, and so is a bot showing someone else's badge.</p>
</section>

<section class="stats" id="stats">
  <div><span class="n" id="s-pages">–</span><span class="l">pages sold to agents</span></div>
  <div><span class="n" id="s-earned">–</span><span class="l">CCD earned</span></div>
  <div><span class="n" id="s-agents">–</span><span class="l">verified agents paid</span></div>
  <div><span class="n" id="s-balance">–</span><span class="l">publisher balance (CCD)</span></div>
</section>

<section class="demo">
  <h2>Try it live</h2>
  <p class="muted">Each button runs a crawler from our server against this site, on Concordium ${c.network}. Payments settle on chain in about 10 seconds.</p>
  <div class="buttons">
    <button data-mode="unverified" class="ghost">1 · Scraper without a badge</button>
    <button data-mode="borrowed" class="ghost">2 · Bot with a borrowed badge</button>
    <button data-mode="verified">3 · Verified research agent</button>
  </div>
  <ol class="log" id="log"><li class="muted">Pick a crawler to see what happens.</li></ol>
</section>

<section>
  <h2>Receipts</h2>
  <p class="muted">Each row is a finalized x402 payment on Concordium. The badge links to the agent's live registry check.</p>
  <table><thead><tr><th>When</th><th>Page</th><th>Agent badge</th><th>Owner</th><th>Paid</th><th>Transaction</th></tr></thead><tbody id="receipts"><tr><td colspan="6" class="muted">No payments yet.</td></tr></tbody></table>
</section>

<section class="how">
  <h2>For publishers: one middleware</h2>
<pre><code>import { createTollhouse } from "tollhouse";
const toll = createTollhouse({ policy: { pricePerPage: 10_000n, payTo }, sponsor, publicUrl });
const d = await toll.decide(req);   // human | deny 403 | pay 402 | paid
</code></pre>
  <h2>For agents: three headers</h2>
<pre><code>GET /articles/selling-a-sentence
X-Concordium-Badge: &lt;your CIS-8004 badge&gt;
→ 402 PAYMENT-REQUIRED (x402 v2, exact, CCD, feePayer = publisher's sponsor)
GET … + PAYMENT-SIGNATURE: &lt;sender-signed sponsored transfer from your agent wallet&gt;
→ 200 text/markdown + PAYMENT-RESPONSE + Tollhouse-Receipt</code></pre>
  <p class="muted">Machine-readable terms: <a href="/.well-known/tollhouse.json">/.well-known/tollhouse.json</a> · Publisher <code>${c.publisher.slice(0, 10)}…</code> · Gas sponsor <code>${c.sponsor.slice(0, 10)}…</code>${c.badge ? ` · Our agent's badge <a href="https://agent-registry-mcp.concordium.com/v1/badge-check/${c.badge}?network=${c.network}">${c.badge}</a>` : ""}</p>
</section>
</main>
<script>
const $ = (id) => document.getElementById(id);
const ccd = (m) => (Number(m) / 1e6).toLocaleString("en", { maximumFractionDigits: 6 });
const short = (s) => s ? s.slice(0, 8) + "…" + s.slice(-4) : "";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
async function refresh() {
  const s = await (await fetch("/api/state")).json();
  $("s-pages").textContent = s.totals.pages;
  $("s-earned").textContent = ccd(s.totals.earned);
  $("s-agents").textContent = s.totals.agents;
  $("s-balance").textContent = s.accounts.publisher.balance == null ? "–" : ccd(s.accounts.publisher.balance);
  if (s.receipts.length) $("receipts").innerHTML = s.receipts.map((r) =>
    "<tr><td>" + new Date(r.at).toLocaleString() + "</td><td><a href='" + esc(r.path) + "'>" + esc(r.path.replace("/articles/", "")) + "</a></td>" +
    "<td><a href='https://agent-registry-mcp.concordium.com/v1/badge-check/" + esc(r.badge) + "?network=" + s.network + "'>" + esc(r.badge) + "</a> #" + r.tokenId + "</td>" +
    "<td><code>" + short(r.owner) + "</code></td><td>" + ccd(r.amount) + " CCD</td><td><a href='" + esc(r.explorer) + "'>" + short(r.tx) + "</a></td></tr>").join("");
}
function line(cls, html) { const li = document.createElement("li"); li.className = cls; li.innerHTML = html; $("log").appendChild(li); li.scrollIntoView({ block: "nearest" }); }
function show(e) {
  const p = e.url ? new URL(e.url).pathname : "";
  if (e.type === "info") line("info", esc(e.message));
  else if (e.type === "request") line("", "→ GET <code>" + esc(p) + "</code>");
  else if (e.type === "blocked") line("bad", "✕ " + e.status + " <strong>" + esc(e.body?.error ?? "blocked") + "</strong>: " + esc(e.body?.message ?? e.body?.reason ?? ""));
  else if (e.type === "quote") line("", "402 Payment Required: " + ccd(e.amount) + " CCD to <code>" + short(e.payTo) + "</code>, gas paid by <code>" + short(e.feePayer) + "</code>. Signing…");
  else if (e.type === "paid") line("good", "✓ Paid " + ccd(e.amount) + " CCD, finalized: <a href='" + esc(e.explorer) + "' target=_blank>" + short(e.tx) + "</a>");
  else if (e.type === "page") line("good", "✓ Read “" + esc(e.title) + "” (" + e.bytes + " bytes of markdown)");
  else if (e.type === "skip") line("muted", "· " + esc(e.reason));
  else if (e.type === "done") line("info", "Done: " + e.pages + " page(s), " + ccd(e.spent) + " CCD spent.");
  else if (e.type === "busy" || e.type === "error") line("bad", esc(e.message));
}
document.querySelectorAll("button[data-mode]").forEach((b) => b.onclick = () => {
  document.querySelectorAll("button").forEach((x) => x.disabled = true);
  $("log").innerHTML = "";
  const es = new EventSource("/api/demo?mode=" + b.dataset.mode);
  es.onmessage = (m) => { const e = JSON.parse(m.data); show(e); if (e.type === "paid") refresh(); };
  es.onerror = () => { es.close(); document.querySelectorAll("button").forEach((x) => x.disabled = false); refresh(); };
});
refresh(); setInterval(refresh, 15000);
</script>`;
}
