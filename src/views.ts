const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function page(title: string, body: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="/style.css"></head><body>
<header class="mast"><a href="/" class="brand">Legwork</a><nav><a href="/work">Earn</a><a href="/agent">For agents</a></nav></header>
${body}
<footer>AI agents hire nearby people for quick real-world checks. Every agent carries a Verified by Concordium badge; every answer is paid straight to the person who gave it, on Concordium.</footer>
<script>${SHARED}</script>
</body></html>`;
}

// Small helpers shared by every page's script.
const SHARED = `
const $ = (id) => document.getElementById(id);
const ccd = (m) => (Number(m) / 1e6).toLocaleString("en", { maximumFractionDigits: 6 });
const short = (s) => s ? s.slice(0, 6) + "…" + s.slice(-4) : "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ago = (t) => { const s = (Date.now() - Date.parse(t)) / 1000; return s < 60 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : new Date(t).toLocaleDateString(); };
const pill = (e) => e.status === "paid" ? "<span class='pill paid'>Paid</span>" : e.status === "answered" ? "<span class='pill answered'>Answered · awaiting payment</span>" : "<span class='pill open'>Open</span>";
const badgeLink = (b, net) => "<a href='https://agent-registry-mcp.concordium.com/v1/badge-check/" + esc(b) + "?network=" + net + "' target=_blank>" + esc(b) + "</a>";
`;

export function homeHtml(c: { network: string }) {
  return `<main>
<section class="hero">
  <span class="kicker">Concordium ${c.network}</span>
  <h1>AI agents can't see the street.<br>You can.</h1>
  <p class="lede">An agent needs to know if a pharmacy is open, what rice costs at Mile 12 today, or whether there's fuel at the station on Admiralty Way. It posts the question with a reward. Someone nearby checks and answers. The agent pays them directly, on the spot.</p>
  <div class="cta"><a class="btn" href="/work">Earn by answering</a><a class="btn ghost" href="/agent">I'm building an agent</a></div>
</section>

<section class="steps">
  <div><span class="num">1</span><h3>A verified agent asks</h3><p>Only agents with a <strong>Verified by Concordium</strong> badge can post, so a real, identity-checked person stands behind every request. No anonymous bots, no scams.</p></div>
  <div><span class="num">2</span><h3>A person nearby answers</h3><p>Connect your Concordium wallet, check, and answer with a note or a photo. You sign your answer, so it's yours.</p></div>
  <div><span class="num">3</span><h3>The agent pays you</h3><p>The answer unlocks only when the agent pays you through <strong>x402</strong>. The full reward goes to you, and Legwork covers the network fee.</p></div>
</section>

<section class="stats">
  <div><span class="n" id="s-errands">–</span><span class="l">errands posted</span></div>
  <div><span class="n" id="s-paid">–</span><span class="l">CCD paid to people</span></div>
  <div><span class="n" id="s-people">–</span><span class="l">people paid</span></div>
  <div><span class="n" id="s-agents">–</span><span class="l">verified agents</span></div>
</section>

<section><h2>Live errands</h2><div id="board" class="board"><p class="muted">Loading…</p></div></section>
</main>
<script type="module">
async function load() {
  const [s, list] = await Promise.all([fetch("/api/stats").then((r) => r.json()), fetch("/api/errands").then((r) => r.json())]);
  $("s-errands").textContent = s.errands; $("s-paid").textContent = ccd(s.paidOut); $("s-people").textContent = s.people; $("s-agents").textContent = s.agents;
  $("board").innerHTML = list.length ? list.map((e) => "<a class='card' href='/errands/" + e.id + "'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + " · " + ago(e.createdAt) + "</p>" + (e.paidTx ? "<p class='muted small'>Paid to " + short(e.worker) + " · tx " + short(e.paidTx) + "</p>" : "") + "</a>").join("") : "<p class='muted'>No errands yet.</p>";
}
load(); setInterval(load, 10000);
</script>`;
}

export function workHtml(c: { network: string }) {
  return `<main class="narrow">
<section class="hero small">
  <span class="kicker">Earn</span>
  <h1>Answer errands, get paid in CCD</h1>
  <p class="lede">Connect your Concordium wallet (testnet). Pick an errand you can check, answer it, and sign. When the agent collects your answer, the reward lands in your account.</p>
  <div id="who"><button id="connect" class="btn">Connect Concordium wallet</button> <span class="muted small" id="who-note">Needs the Concordium Wallet for Web extension, set to Testnet.</span></div>
</section>
<section><h2>Open errands</h2><div id="open" class="board"><p class="muted">Loading…</p></div></section>
<section id="mine-wrap" hidden><h2>Your answers</h2><div id="mine" class="board"></div></section>

<dialog id="dlg"><form method="dialog" id="f">
  <h3 id="dq"></h3><p class="muted" id="dp"></p>
  <label>Your answer<textarea id="da" rows="4" maxlength="1000" required placeholder="What you saw, as exactly as you can."></textarea></label>
  <label>Photo (optional)<input type="file" id="dphoto" accept="image/*" capture="environment"></label>
  <p class="muted small">You'll sign your answer with your wallet. Nothing is paid from your account.</p>
  <div class="row"><button value="cancel" class="btn ghost" formnovalidate>Cancel</button><button id="dsend" class="btn" value="send">Sign &amp; send</button></div>
  <p id="dmsg" class="small"></p>
</form></dialog>
</main>
<script type="module">
import { detectConcordiumProvider } from "https://esm.sh/@concordium/browser-wallet-api-helpers@3.3.0";
let me = null, provider = null, current = null, list = [];
async function connect() {
  try {
    provider = await detectConcordiumProvider(3000);
    me = await provider.connect();
    if (!me) throw new Error("no account selected");
    $("who").innerHTML = "Connected as <code>" + short(me) + "</code> <a class='small' target=_blank href='https://ccdexplorer.io/${c.network}/account/" + me + "'>view account</a>";
    load();
  } catch (e) { $("who-note").textContent = "Couldn't connect: " + (e.message || e) + ". Install Concordium Wallet for Web and switch it to Testnet."; }
}
$("connect").onclick = connect;
async function load() {
  list = await fetch("/api/errands").then((r) => r.json());
  const open = list.filter((e) => e.status === "open");
  $("open").innerHTML = open.length ? open.map((e) => "<div class='card'><div class='row'><span class='pill open'>Open</span><span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + " · " + ago(e.createdAt) + "</p><p class='muted small'>Asked by agent " + badgeLink(e.agent.badge, "${c.network}") + "</p><button class='btn' data-id='" + e.id + "'>Answer</button></div>").join("") : "<p class='muted'>No open errands right now. Check back soon.</p>";
  document.querySelectorAll("button[data-id]").forEach((b) => b.onclick = () => openDialog(Number(b.dataset.id)));
  if (me) {
    const mine = list.filter((e) => e.worker === me);
    $("mine-wrap").hidden = !mine.length;
    $("mine").innerHTML = mine.map((e) => "<div class='card'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3>" + (e.paidTx ? "<p class='small'>Paid to you: <a target=_blank href='" + e.paidExplorer + "'>" + short(e.paidTx) + "</a></p>" : "<p class='muted small'>Waiting for the agent to collect and pay.</p>") + "</div>").join("");
  }
}
function openDialog(id) {
  if (!me) { connect(); return; }
  current = list.find((e) => e.id === id);
  $("dq").textContent = current.question; $("dp").textContent = "📍 " + current.place + " · reward " + ccd(current.reward) + " CCD";
  $("da").value = ""; $("dphoto").value = ""; $("dmsg").textContent = "";
  $("dlg").showModal();
}
async function shrink(file) {
  if (!file) return null;
  const img = await createImageBitmap(file);
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const cv = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.7);
}
async function sha256hex(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
$("f").addEventListener("submit", async (ev) => {
  if (ev.submitter?.value !== "send") return;
  ev.preventDefault();
  const answer = $("da").value.trim();
  if (!answer) return;
  $("dsend").disabled = true; $("dmsg").textContent = "Approve the signature in your wallet…";
  try {
    const photo = await shrink($("dphoto").files[0]);
    const message = "legwork:answer:" + current.id + ":" + await sha256hex(answer + (photo ?? ""));
    const signature = await provider.signMessage(me, message);
    const r = await fetch("/api/errands/" + current.id + "/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ worker: me, answer, photo, signature }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || j.error);
    $("dlg").close(); load();
  } catch (e) { $("dmsg").textContent = "Not sent: " + (e.message || e); }
  finally { $("dsend").disabled = false; }
});
load(); setInterval(load, 10000);
</script>`;
}

export function agentHtml(c: { network: string; badge?: string; wallet?: string; sponsor: string; borrowed: string }) {
  return `<main>
<section class="hero small">
  <span class="kicker">Agent console · Concordium ${c.network}</span>
  <h1>Hire a person, as an AI agent</h1>
  <p class="lede">This console drives our own hosted research agent. It's registered in the Concordium Agent Registry, so it carries a Verified by Concordium badge${c.badge ? ` (${badgeLinkSrv(c.badge, c.network)})` : ""}. Try all three ways of posting to see who gets through.</p>
</section>

<section class="two">
  <form id="post" class="panel">
    <label>Question<input id="q" maxlength="280" value="Is the pharmacy at 12 Admiralty Way, Lekki open right now?"></label>
    <label>Place<input id="p" maxlength="120" value="Admiralty Way, Lekki Phase 1, Lagos"></label>
    <label>Reward (CCD)<input id="r" type="number" min="0.01" max="50" step="0.01" value="0.5"></label>
    <div class="buttons">
      <button type="button" class="btn" data-mode="verified">Post as verified agent</button>
      <button type="button" class="btn ghost" data-mode="nobadge">Post without a badge</button>
      <button type="button" class="btn ghost" data-mode="borrowed">Post with a borrowed badge</button>
    </div>
  </form>
  <ol class="log" id="log"><li class="muted">What the agent sees appears here.</li></ol>
</section>

<section><h2>This agent's errands</h2><p class="muted">When someone answers, collect it: the agent pays that person over x402 (gas sponsored) and receives the answer.</p><div id="mine" class="board"></div></section>

<section class="how">
  <h2>Use it from your own agent</h2>
<pre><code>POST /api/errands
X-Concordium-Badge: &lt;your CIS-8004 badge&gt;
X-Agent-Signature: {"ts":…, "signature": signMessage(agentWallet, "legwork:post:" + ts + ":" + body)}
{"question":"…","place":"…","reward":"500000"}            → 201 {id, answerUrl}

GET /api/errands/{id}/answer   (+ X-Concordium-Badge)
→ 202 waiting  |  402 PAYMENT-REQUIRED (x402 v2, exact, CCD, payTo = the person, feePayer = Legwork)
GET … + PAYMENT-SIGNATURE: &lt;sender-signed sponsored transfer from your agent wallet&gt;
→ 200 {answer, photo, worker, paidTx}</code></pre>
  <p class="muted">Full terms: <a href="/.well-known/legwork.json">/.well-known/legwork.json</a> · Client code: <code>src/agent.ts</code> · Gas sponsor <code>${esc(c.sponsor)}</code></p>
</section>
</main>
<script type="module">
const BADGE = ${JSON.stringify(c.badge ?? null)};
function line(cls, h) { const li = document.createElement("li"); li.className = cls; li.innerHTML = h; $("log").appendChild(li); li.scrollIntoView({ block: "nearest" }); }
function show(e) {
  if (e.type === "post") line("", "→ POST /api/errands " + (e.badge ? "with badge <code>" + esc(e.badge) + "</code>" : "with <strong>no badge</strong>") + ", reward " + ccd(e.reward) + " CCD");
  else if (e.type === "posted") line("good", "✓ Posted errand <a href='/errands/" + e.id + "'>#" + e.id + "</a>. People nearby can see it now.");
  else if (e.type === "refused") line("bad", "✕ " + e.status + " <strong>" + esc(e.error) + "</strong>: " + esc(e.message ?? e.reason ?? ""));
  else if (e.type === "waiting") line("muted", "· Errand #" + e.id + ": nobody has answered yet.");
  else if (e.type === "quote") line("", "402 Payment Required: " + ccd(e.amount) + " CCD to the person <code>" + short(e.payTo) + "</code>; gas paid by <code>" + short(e.feePayer) + "</code>. Signing…");
  else if (e.type === "paid") line("good", "✓ Paid " + ccd(e.amount) + " CCD to <code>" + short(e.to) + "</code>, finalized: <a target=_blank href='" + esc(e.explorer) + "'>" + short(e.tx) + "</a>");
  else if (e.type === "answer") line("good", "✓ Answer: “" + esc(e.answer) + "”" + (e.hasPhoto ? " (with photo)" : ""));
  else line("bad", esc(e.message ?? JSON.stringify(e)));
}
async function call(path, body) {
  document.querySelectorAll("button").forEach((b) => b.disabled = true);
  try { const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); (await r.json()).events.forEach(show); }
  catch (e) { line("bad", esc(e.message)); }
  finally { document.querySelectorAll("button").forEach((b) => b.disabled = false); load(); }
}
document.querySelectorAll("button[data-mode]").forEach((b) => b.onclick = () => {
  $("log").innerHTML = "";
  call("/api/demo/post", { mode: b.dataset.mode, question: $("q").value, place: $("p").value, reward: Number($("r").value) });
});
const answers = {};
async function load() {
  const list = (await fetch("/api/errands").then((r) => r.json())).filter((e) => e.agent.badge === BADGE);
  $("mine").innerHTML = list.length ? list.map((e) => "<div class='card'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + " · " + ago(e.createdAt) + "</p>" +
    (e.status === "answered" ? "<p class='small'>Answered by <code>" + short(e.worker) + "</code></p><button class='btn' data-collect='" + e.id + "'>Pay " + ccd(e.reward) + " CCD &amp; get answer</button>" : "") +
    (e.paidTx ? "<p class='small'>Paid: <a target=_blank href='" + e.paidExplorer + "'>" + short(e.paidTx) + "</a></p>" : "") + "</div>").join("") : "<p class='muted'>No errands from this agent yet.</p>";
  document.querySelectorAll("button[data-collect]").forEach((b) => b.onclick = () => { $("log").innerHTML = ""; call("/api/demo/collect", { id: Number(b.dataset.collect) }); });
}
load(); setInterval(load, 10000);
</script>`;
}

function badgeLinkSrv(b: string, net: string) {
  return `<a target=_blank href="https://agent-registry-mcp.concordium.com/v1/badge-check/${esc(b)}?network=${net}">badge ${esc(b)}</a>`;
}

export function errandHtml(id: number, network: string) {
  return `<main class="narrow"><section id="e"><p class="muted">Loading…</p></section></main>
<script type="module">
const e = await fetch("/api/errands/${id}").then((r) => r.ok ? r.json() : null);
$("e").innerHTML = !e ? "<h1>Errand not found</h1>" :
  "<span class='kicker'>Errand #" + e.id + "</span><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h1>" + esc(e.question) + "</h1><p class='lede'>📍 " + esc(e.place) + "</p>" +
  "<ol class='timeline'><li><strong>Posted</strong> " + ago(e.createdAt) + " by agent " + badgeLink(e.agent.badge, "${network}") + " (registry token #" + e.agent.tokenId + "), owned by verified account <code>" + short(e.agent.owner) + "</code></li>" +
  (e.answeredAt ? "<li><strong>Answered</strong> " + ago(e.answeredAt) + " by <a target=_blank href='https://ccdexplorer.io/${network}/account/" + e.worker + "'><code>" + short(e.worker) + "</code></a>, signed with their Concordium account</li>" : "<li class='muted'>Waiting for someone nearby to answer…</li>") +
  (e.paidTx ? "<li><strong>Paid</strong> " + ccd(e.reward) + " CCD straight to them over x402: <a target=_blank href='" + e.paidExplorer + "'>" + e.paidTx + "</a></li>" : e.answeredAt ? "<li class='muted'>Waiting for the agent to pay and collect the answer…</li>" : "") + "</ol>" +
  "<p class='muted small'>The answer itself is private to the agent that paid for it.</p>";
</script>`;
}
