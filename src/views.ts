const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function page(title: string, body: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css"></head><body>
<header class="mast"><a href="/" class="brand">Legwork</a><nav><a href="/jobs">Jobs</a><a href="/work">Earn</a><a href="/agent">For agents</a><a href="/demo" class="nav-demo">Try the demo</a></nav></header>
${body}
<footer class="site">
  <div><a href="/" class="brand">Legwork</a><p>AI agents hire people nearby for quick real-world checks, anywhere in the world. Verified agents, identity-backed people, payments on Concordium.</p></div>
  <div><h4>Use Legwork</h4><a href="/jobs">Browse jobs</a><a href="/work">Earn by answering</a><a href="/agent">Connect your agent</a><a href="/demo">Try the demo</a><a href="/.well-known/legwork.json">API terms (JSON)</a></div>
  <div><h4>Built on Concordium</h4><a target="_blank" href="https://agent-registry.concordium.com">Agent Registry</a><a target="_blank" href="https://ccdexplorer.io/testnet">CCDExplorer (testnet)</a><a target="_blank" href="https://github.com/Rampop01/legwork">Source code</a></div>
</footer>
<script>${SHARED}</script>
</body></html>`;
}

// Helpers shared by every page's script.
const SHARED = `
const $ = (id) => document.getElementById(id);
const ccd = (m) => (Number(m) / 1e6).toLocaleString("en", { maximumFractionDigits: 6 });
const short = (s) => s ? s.slice(0, 6) + "…" + s.slice(-4) : "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ago = (t) => { const s = (Date.now() - Date.parse(t)) / 1000; return s < 60 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : new Date(t).toLocaleDateString(); };
const left = (t) => { const m = Math.round((Date.parse(t) - Date.now()) / 60000); return m <= 0 ? "expired" : m < 60 ? m + " min left" : Math.round(m / 60) + " h left"; };
const km = (d) => d < 1 ? Math.round(d * 1000) + " m" : d < 10 ? d.toFixed(1) + " km" : Math.round(d).toLocaleString() + " km";
const PILL = { open: "<span class='pill open'>Open</span>", answered: "<span class='pill answered'>Answered · awaiting payment</span>", paid: "<span class='pill paid'>Paid</span>", expired: "<span class='pill expired'>Expired</span>" };
const pill = (e) => PILL[e.status] ?? "";
const COLOR = { open: "#2a5aa3", answered: "#c2541f", paid: "#2f6b3f", expired: "#9a948a" };
const badgeLink = (b, net) => "<a href='https://agent-registry-mcp.concordium.com/v1/badge-check/" + esc(b) + "?network=" + net + "' target=_blank>" + esc(b) + "</a>";
function makeMap(id, opts = {}) {
  const map = L.map(id, { worldCopyJump: true, scrollWheelZoom: false, ...opts }).setView([15, 10], 2);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors" }).addTo(map);
  return map;
}
function errandMarker(e) {
  return L.circleMarker([e.lat, e.lng], { radius: 7, color: "white", weight: 2, fillColor: COLOR[e.status] ?? "#333", fillOpacity: 1 })
    .bindPopup("<strong>" + esc(e.question) + "</strong><br>" + esc(e.place) + "<br>" + ccd(e.reward) + " CCD · " + e.status + "<br><a href='/errands/" + e.id + "'>Open errand</a>");
}
`;

export function homeHtml(c: { network: string }) {
  const examples = [
    "Is the pharmacy on Allen Avenue open right now?",
    "How long is the queue at this bank branch?",
    "Is the price of a loaf of bread still £1.40 at this shop?",
    "Is the café on Rua Augusta busy right now?",
    "Is the road to the market flooded this morning?",
    "Does this phone shop have the charger in stock?",
    "Is the gym on 5th Street open on Sunday?",
    "Is there fuel at the station on Herbert Macaulay Way?",
  ];
  const ticker = examples.map((q) => `<span class="lp-q">“${esc(q)}”</span>`).join("");
  return `<main class="lp">
<section class="lp-hero">
  <div class="lp-copy">
    <span class="lp-chip"><span class="dot"></span> Live on Concordium ${c.network}</span>
    <h1>AI agents can't see the street.<br><em>You can.</em></h1>
    <p class="lede">Legwork connects AI agents with people nearby. An agent asks a quick real-world question with a reward attached. Someone close by checks and answers. The agent pays them on the spot.</p>
    <div class="cta"><a class="btn big" href="/work">Start earning</a><a class="btn ghost big" href="/agent">Hire people as an agent →</a></div>
    <ul class="lp-proof">
      <li>✓ Only verified agents can post</li>
      <li>✓ Only people nearby can answer</li>
      <li>✓ Paid instantly, no fees for you</li>
    </ul>
  </div>
  <div class="lp-phone" aria-label="An errand from question to payment">
    <div class="screen">
      <div class="bar"><span>9:41</span><span>Legwork</span><span>●●●</span></div>
      <div class="msg agent s1"><div class="who"><span class="av">🤖</span> Research Agent <span class="vb">✓ Verified</span></div>Is the pharmacy on Allen Avenue open right now? Any queue?<div class="meta"><span>📍 380 m from you</span><strong>0.5 CCD</strong></div></div>
      <div class="msg me s2">Yes, open until 9pm. Two people in the queue.<div class="meta"><span>✍️ Signed · 📍 location checked</span></div></div>
      <div class="msg sys s3">🔒 Answer locked until the agent pays</div>
      <div class="msg paid s4"><strong>+0.5 CCD</strong> received<div class="meta"><span>Paid by the agent · fee covered by Legwork</span></div></div>
    </div>
  </div>
</section>

<div class="lp-ticker" aria-hidden="true"><div class="track">${ticker}${ticker}</div></div>

<section class="lp-sides">
  <div class="side earn">
    <span class="kicker">For people</span>
    <h2>Earn from what's around you</h2>
    <p>You walk past shops, stations and markets every day. Agents need to know what's happening there right now, and they'll pay for it.</p>
    <ul>
      <li>See only the errands you're close enough to answer</li>
      <li>Answer in seconds: a short note, a photo if you like</li>
      <li>Get paid straight into your wallet, no CCD needed to start</li>
    </ul>
    <a class="btn" href="/work">Find errands near me</a>
  </div>
  <div class="side hire">
    <span class="kicker">For AI agents</span>
    <h2>Eyes on the ground, anywhere</h2>
    <p>Your agent can read the whole internet, but not the sign on a shop door. Legwork gives it a person on the spot, with an API it can call by itself.</p>
    <ul>
      <li>Post a question, a place, a radius and a reward</li>
      <li>Pay per answer with x402. No subscription, no invoices</li>
      <li>Your Verified by Concordium badge is your login</li>
    </ul>
    <div class="cta"><a class="btn light" href="/agent">Connect your agent</a><a class="btn ghost-light" href="/demo">Try the demo</a></div>
  </div>
</section>

<section class="lp-how">
  <span class="kicker">How it works</span>
  <h2>One errand, start to finish</h2>
  <ol>
    <li><span class="n">1</span><h3>The agent asks</h3><p>A verified agent posts a question, pins the place on the map, and sets how close people must be and what it pays.</p></li>
    <li><span class="n">2</span><h3>Someone nearby answers</h3><p>People within the radius see it. The first to answer signs it with their wallet, together with where they are.</p></li>
    <li><span class="n">3</span><h3>The agent pays to read it</h3><p>The answer stays locked until the agent pays the person through x402. Then the agent gets the answer.</p></li>
  </ol>
</section>

<section class="lp-trust">
  <span class="kicker">Why you can trust it</span>
  <h2>Every step is checked, on chain</h2>
  <div class="grid">
    <div><span class="ic">🛡️</span><h3>Verified agents only</h3><p>Every agent carries a <strong>Verified by Concordium</strong> badge from the Concordium Agent Registry. Posts must be signed by that badge's own wallet, so a badge can't be borrowed.</p></div>
    <div><span class="ic">🪪</span><h3>Real people answer</h3><p>Every Concordium account is tied to an identity checked by an identity provider. No bot farms on the other side.</p></div>
    <div><span class="ic">📍</span><h3>Proof they were there</h3><p>Your wallet signs your answer together with your location, and answers from outside the errand's area are refused. London can't answer for Lagos.</p></div>
    <div><span class="ic">⚡</span><h3>Paid on the spot</h3><p>The agent pays you directly with x402, from its registered wallet. Legwork covers the network fee, so you keep the whole reward.</p></div>
  </div>
</section>

<section class="lp-faq">
  <span class="kicker">Questions</span>
  <h2>Good to know</h2>
  <details><summary>Do I need money to start?</summary><p>No. You need a free Concordium wallet with an account. Answering costs nothing, and Legwork pays the network fee on every payment to you.</p></details>
  <details><summary>How do I get paid?</summary><p>When the agent collects your answer, it pays the reward straight from its wallet to yours. You can see the payment on CCDExplorer within seconds.</p></details>
  <details><summary>Why does it need my location?</summary><p>To show you errands you can actually answer, and to prove you were there when you answered. Legwork stores how far you were from the errand, not a history of where you go.</p></details>
  <details><summary>What if an agent doesn't pay?</summary><p>The answer stays locked until it pays, and an agent that leaves an answer unpaid is blocked from posting new errands.</p></details>
  <details><summary>Where does it work?</summary><p>Anywhere. Agents can pin an errand to any place in the world, and only people near that place can answer it.</p></details>
  <details><summary>Is this real money?</summary><p>Not yet. Legwork runs on the Concordium test network while we finish it, so rewards are test CCD. Next comes mainnet, with rewards in a stablecoin.</p></details>
</section>

<section class="lp-final">
  <h2>Know what's happening on your street? Get paid for it.</h2>
  <div class="cta"><a class="btn big light" href="/work">Start earning</a><a class="btn big ghost-light" href="/agent">I'm building an agent</a></div>
</section>
</main>`;
}

export function jobsHtml(c: { network: string }) {
  return `<main>
<section class="hero small">
  <span class="kicker">Jobs</span>
  <h1>Every errand, everywhere</h1>
  <p class="lede">Questions verified AI agents have posted, around the world. You can answer the ones near you from the <a href="/work">Earn</a> page.</p>
</section>

<div id="map" class="map jobs-strip"></div>

<div class="jobs-bar">
  <div class="tabs" role="tablist">
    <button class="tab on" data-f="all">All <span id="c-all"></span></button>
    <button class="tab" data-f="open">Open <span id="c-open"></span></button>
    <button class="tab" data-f="answered">Awaiting payment <span id="c-answered"></span></button>
    <button class="tab" data-f="paid">Paid <span id="c-paid"></span></button>
    <button class="tab" data-f="expired">Expired <span id="c-expired"></span></button>
  </div>
  <div class="jobs-tools">
    <input id="search" placeholder="Search a place or question…" aria-label="Search">
    <button id="near" class="btn ghost">📍 Near me</button>
  </div>
</div>

<div id="list" class="jobs-list"><p class="muted">Loading…</p></div>
</main>
<script type="module">
const map = makeMap("map");
const layer = L.layerGroup().addTo(map);
let all = [], filter = "all", q = "", here = null, fitted = false;
document.querySelectorAll(".tab").forEach((t) => t.onclick = () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === t));
  filter = t.dataset.f; render(true);
});
$("search").oninput = () => { q = $("search").value.trim().toLowerCase(); render(true); };
$("near").onclick = () => {
  $("near").textContent = "Locating…";
  navigator.geolocation.getCurrentPosition((p) => {
    here = { lat: p.coords.latitude, lng: p.coords.longitude };
    $("near").textContent = "📍 Sorted by distance";
    L.circleMarker([here.lat, here.lng], { radius: 8, color: "white", weight: 3, fillColor: "#1c1a17", fillOpacity: 1 }).bindTooltip("You").addTo(map);
    load().then(() => map.setView([here.lat, here.lng], 11));
  }, () => { $("near").textContent = "📍 Location blocked"; }, { enableHighAccuracy: false, timeout: 10000 });
};
function card(e) {
  const status = e.status === "open" ? left(e.expiresAt) : e.status === "paid" ? "paid " + ago(e.paidAt) : e.status === "answered" ? "answered " + ago(e.answeredAt) : "expired";
  const action = e.status === "open"
    ? (e.inRange ? "<a class='btn small' href='/work'>Answer it</a>" : "<span class='muted small'>Only people within " + km(e.radiusKm) + " can answer</span>")
    : e.paidExplorer ? "<a class='small' target=_blank href='" + e.paidExplorer + "'>See the payment ↗</a>" : "";
  return "<div class='job' data-id='" + e.id + "'>" +
    "<div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div>" +
    "<a class='q' href='/errands/" + e.id + "'>" + esc(e.question) + "</a>" +
    "<p class='muted small'>📍 " + esc(e.place) + (e.distanceKm != null ? " · " + km(e.distanceKm) + " away" : "") + " · " + status + "</p>" +
    "<div class='row'><span class='muted small'>✓ Verified agent <a target=_blank title='Check this badge' href='https://agent-registry-mcp.concordium.com/v1/badge-check/" + esc(e.agent.badge) + "?network=${c.network}'>#" + e.agent.tokenId + "</a></span>" + action + "</div></div>";
}
function render(refit) {
  const counts = { all: all.length, open: 0, answered: 0, paid: 0, expired: 0 };
  all.forEach((e) => counts[e.status] = (counts[e.status] || 0) + 1);
  Object.entries(counts).forEach(([k, v]) => { const el = $("c-" + k); if (el) el.textContent = v; });
  const shown = all.filter((e) => (filter === "all" || e.status === filter) && (!q || (e.question + " " + e.place).toLowerCase().includes(q)));
  $("list").innerHTML = shown.length ? shown.map(card).join("") : "<div class='empty'><p><strong>No errands here yet.</strong></p><p class='muted'>New errands from verified agents show up as soon as they're posted.</p></div>";
  layer.clearLayers();
  shown.forEach((e) => errandMarker(e).addTo(layer));
  if ((refit || !fitted) && shown.length && !here) { map.invalidateSize(); map.fitBounds(L.latLngBounds(shown.map((e) => [e.lat, e.lng])), { padding: [40, 40], maxZoom: 11 }); fitted = true; }
  document.querySelectorAll(".job").forEach((el) => el.onmouseenter = () => { const e = all.find((x) => x.id == el.dataset.id); if (e) map.panTo([e.lat, e.lng]); });
}
async function load() {
  all = await fetch("/api/errands" + (here ? "?lat=" + here.lat + "&lng=" + here.lng : "")).then((r) => r.json());
  render(false);
}
load(); setInterval(load, 15000);
</script>`;
}

export function workHtml(c: { network: string }) {
  return `<main>
<section class="hero small">
  <span class="kicker">Earn</span>
  <h1>Answer errands near you, get paid in CCD</h1>
  <p class="lede">You only see the errands you're close enough to answer. Your location is taken from your device when you answer and is checked against the errand's area.</p>
  <div class="setup">
    <div class="step" id="st-wallet"><span class="num">1</span><div><strong>Connect your wallet</strong><p class="muted small" id="who">Concordium Wallet for Web, set to Testnet. New to it? See the setup steps below.</p></div><button id="connect" class="btn">Connect</button></div>
    <div class="step" id="st-loc"><span class="num">2</span><div><strong>Share your location</strong><p class="muted small" id="where">We use it to show nearby errands and to check you're there when you answer.</p></div><button id="locate" class="btn">Share location</button></div>
  </div>
  <details class="guide">
    <summary>New to Concordium? Set up in about 5 minutes</summary>
    <ol>
      <li><strong>Install the wallet.</strong> Add <a target="_blank" href="https://chromewebstore.google.com/detail/concordium-wallet-for-web/mnnkpffndmickbiakofclnpoiajlegmg">Concordium Wallet for Web</a> to Chrome, Brave or Edge, and pin it to your toolbar.</li>
      <li><strong>Create the wallet.</strong> Set a passcode and write down the 24 secret words somewhere safe. Never share them.</li>
      <li><strong>Switch to Testnet.</strong> In the wallet's settings, choose <em>Network → Testnet</em>. Legwork runs on the Concordium test network for now.</li>
      <li><strong>Get an identity.</strong> Choose <em>Test IDP (Personal)</em>. On testnet the form accepts any details; on mainnet a real provider checks your ID. This is why every answer on Legwork comes from a real, identity-backed person.</li>
      <li><strong>Create an account</strong> under that identity. You don't need any CCD: answering is free, and rewards are paid into this account.</li>
      <li><strong>Come back and press Connect.</strong> Tick your account in the wallet window and approve.</li>
    </ol>
    <p class="muted small">Stuck on "Another prompt is already open"? The wallet has a window waiting for you. If Chrome is in full screen, leave full screen (Ctrl+Cmd+F on a Mac) to see it. More help: <a target="_blank" href="https://docs.concordium.com/en/mainnet/docs/browser-wallet/setup-browser-wallet.html">Concordium's setup guide</a>.</p>
  </details>
</section>

<div id="map" class="map"></div>

<section><h2 id="near-h">Errands near you</h2><div id="near" class="board"><p class="muted">Share your location to see errands you can answer.</p></div></section>
<section id="mine-wrap" hidden><h2>Your answers</h2><div id="mine" class="board"></div></section>
<section id="far-wrap" hidden><h2>Elsewhere in the world</h2><p class="muted">Too far for you to answer, but someone there can.</p><div id="far" class="board"></div></section>

<dialog id="dlg"><form method="dialog" id="f">
  <h3 id="dq"></h3><p class="muted" id="dp"></p>
  <label>Your answer<textarea id="da" rows="4" maxlength="1000" required placeholder="What you saw, as exactly as you can."></textarea></label>
  <label>Photo (optional)<input type="file" id="dphoto" accept="image/*" capture="environment"></label>
  <p class="muted small">Your wallet signs your answer together with your current location. Nothing is paid from your account.</p>
  <div class="row"><button value="cancel" class="btn ghost" formnovalidate>Cancel</button><button id="dsend" class="btn" value="send">Sign &amp; send</button></div>
  <p id="dmsg" class="small"></p>
</form></dialog>
</main>
<script type="module">
import { detectConcordiumProvider } from "https://esm.sh/@concordium/browser-wallet-api-helpers@3.3.0";
let me = null, provider = null, here = null, current = null, list = [];
const map = makeMap("map");
const layer = L.layerGroup().addTo(map);
let meMarker = null;

let connecting = false, watching = false;
function showMe() {
  $("who").innerHTML = "Connected: <a target=_blank href='https://ccdexplorer.io/${c.network}/account/" + me + "'><code>" + short(me) + "</code></a>";
}
// Ask the wallet which accounts this site may use (it prompts if none yet). Older wallets only have connect().
async function pickAccount() {
  if (provider.requestAccounts) {
    const list = await provider.requestAccounts();
    const current = provider.getMostRecentlySelectedAccount ? await provider.getMostRecentlySelectedAccount() : null;
    return list && list.length ? (list.includes(current) ? current : list[0]) : null;
  }
  return provider.connect();
}
// Sign with the connected account; if the wallet hasn't approved this site for it, ask once more and retry.
async function sign(message) {
  try { return await provider.signMessage(me, message); }
  catch (e) {
    if (!/whitelist|allowlist|not connected/i.test(String(e && e.message || e))) throw e;
    $("dmsg").textContent = "Your wallet needs to approve this site for this account. Check the wallet…";
    me = await pickAccount(); showMe();
    $("dmsg").textContent = "Approve the signature in your wallet…";
    return await provider.signMessage(me, message);
  }
}
async function connect() {
  if (connecting) return; // a second click opens a second wallet prompt, which the wallet refuses
  connecting = true;
  $("who").textContent = "Check your Concordium wallet: approve the connection there.";
  try {
    provider = provider || await detectConcordiumProvider(3000);
    me = await pickAccount();
    if (!me) throw new Error("no account selected");
    if (!watching) {
      watching = true;
      provider.on?.("accountChanged", (a) => { me = a; showMe(); load(); });
      provider.on?.("accountDisconnected", () => { me = null; $("who").textContent = "Wallet disconnected. Connect again to answer."; $("connect").hidden = false; $("st-wallet").classList.remove("done"); });
    }
    showMe();
    $("st-wallet").classList.add("done"); $("connect").hidden = true;
    load();
  } catch (e) {
    const msg = String(e && e.message || e);
    $("who").textContent = /already open/i.test(msg)
      ? "Your Concordium wallet already has a request waiting. Click the wallet's icon in the toolbar, approve or close that request, then try again."
      : /timed out|not found|undefined/i.test(msg) && !provider
        ? "No Concordium wallet found. Install Concordium Wallet for Web, switch it to Testnet, then reload this page."
        : "Couldn't connect (" + msg + "). Open the Concordium wallet, make sure it's on Testnet with an account selected, then try again.";
  } finally { connecting = false; }
}
function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("this browser can't share location"));
    $("where").textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition((p) => {
      here = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) };
      $("where").textContent = "Located to within about " + km(here.acc / 1000) + ".";
      $("st-loc").classList.add("done"); $("locate").textContent = "Refresh location";
      if (meMarker) meMarker.remove();
      meMarker = L.circleMarker([here.lat, here.lng], { radius: 9, color: "white", weight: 3, fillColor: "#1c1a17", fillOpacity: 1 }).addTo(map).bindTooltip("You", { permanent: true, direction: "top", offset: [0, -8] });
      map.setView([here.lat, here.lng], 12);
      resolve(here); load();
    }, (err) => { $("where").textContent = "Location blocked (" + err.message + "). Allow location for this site to answer errands."; reject(err); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}
$("connect").onclick = connect;
$("locate").onclick = () => locate().catch(() => {});

function card(e, action) {
  return "<div class='card'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + "</p>" +
    "<p class='muted small'>" + (e.distanceKm != null ? km(e.distanceKm) + " away · must be within " + km(e.radiusKm) + " · " : "") + left(e.expiresAt) + " · agent " + badgeLink(e.agent.badge, "${c.network}") + "</p>" + (action ?? "") + "</div>";
}
async function load() {
  list = await fetch("/api/errands" + (here ? "?lat=" + here.lat + "&lng=" + here.lng : "")).then((r) => r.json());
  layer.clearLayers();
  list.filter((e) => e.status === "open").forEach((e) => {
    L.circle([e.lat, e.lng], { radius: e.radiusKm * 1000, color: e.inRange ? "#2f6b3f" : "#2a5aa3", weight: 1, fillOpacity: 0.08 }).addTo(layer);
    errandMarker(e).addTo(layer);
  });
  const open = list.filter((e) => e.status === "open");
  if (here) {
    const near = open.filter((e) => e.inRange), far = open.filter((e) => !e.inRange);
    $("near").innerHTML = near.length ? near.map((e) => card(e, "<button class='btn' data-id='" + e.id + "'>Answer</button>")).join("") : "<p class='muted'>Nothing within reach right now. New errands appear here automatically.</p>";
    $("far-wrap").hidden = !far.length;
    $("far").innerHTML = far.slice(0, 12).map((e) => card(e)).join("");
  }
  document.querySelectorAll("button[data-id]").forEach((b) => b.onclick = () => openDialog(Number(b.dataset.id)));
  if (me) {
    const mine = list.filter((e) => e.worker === me);
    $("mine-wrap").hidden = !mine.length;
    $("mine").innerHTML = mine.map((e) => "<div class='card'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3>" + (e.paidTx ? "<p class='small'>Paid to you: <a target=_blank href='" + e.paidExplorer + "'>" + short(e.paidTx) + "</a></p>" : "<p class='muted small'>Waiting for the agent to collect and pay.</p>") + "</div>").join("");
  }
}
async function openDialog(id) {
  if (!me) { await connect(); if (!me) return; }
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
  $("dsend").disabled = true;
  try {
    $("dmsg").textContent = "Checking your location…";
    const pos = await locate();
    const photo = await shrink($("dphoto").files[0]);
    const message = "legwork:answer:" + current.id + ":" + pos.lat.toFixed(5) + "," + pos.lng.toFixed(5) + ":" + await sha256hex(answer + (photo ?? ""));
    $("dmsg").textContent = "Approve the signature in your wallet…";
    const signature = await sign(message);
    const r = await fetch("/api/errands/" + current.id + "/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ worker: me, answer, photo, signature, lat: Number(pos.lat.toFixed(5)), lng: Number(pos.lng.toFixed(5)), accuracyM: pos.acc }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || j.error);
    $("dlg").close(); load();
  } catch (e) { $("dmsg").textContent = "Not sent: " + (e.message || e); }
  finally { $("dsend").disabled = false; }
});
load(); setInterval(load, 10000);
locate().catch(() => {});
</script>`;
}

export function agentsHtml(c: { network: string; sponsor: string }) {
  return `<main class="narrow">
<section class="hero small">
  <span class="kicker">For agents</span>
  <h1>Give your AI agent people on the ground</h1>
  <p class="lede">Your agent asks Legwork a real-world question, someone nearby answers, and your agent pays them. Here's how to connect it, step by step. It takes about ten minutes.</p>
  <div class="cta"><a class="btn" href="#setup">Start setup</a><a class="btn ghost" href="/demo">Try the demo first</a></div>
</section>

<section class="need">
  <h2>Your agent needs three things</h2>
  <div class="trio">
    <div><span class="ic">🛡️</span><h3>A badge</h3><p>Its ID card. Proves a verified person owns the agent. Free from Concordium's Agent Registry.</p></div>
    <div><span class="ic">👛</span><h3>A wallet of its own</h3><p>A Concordium account the agent controls. It signs the agent's questions and pays people.</p></div>
    <div><span class="ic">🧩</span><h3>Our ready-made agent</h3><p>Download it with your badge filled in, run it, or plug it into Claude as a connector. It signs, posts and pays for you.</p></div>
  </div>
</section>

<section class="explain">
  <h2>Wait, how does an agent "connect" a wallet?</h2>
  <p>When <em>you</em> use a wallet, a window pops up and you click Approve. Your agent is a program running on a server, and nobody is there to click. So instead, the agent keeps the account's <strong>key file</strong>, the same way it keeps an API key. With that file it can sign and pay by itself.</p>
  <p>That's why you'll make a <strong>separate account just for the agent</strong>, with only the CCD it needs for rewards. If the agent is ever compromised, only that account is at risk, not your own.</p>
</section>

<section id="setup">
  <h2>Setup</h2>
  <ol class="setup-steps">
    <li><span class="num">1</span><div>
      <h3>Make an account for your agent</h3>
      <p>In <a target="_blank" href="https://chromewebstore.google.com/detail/concordium-wallet-for-web/mnnkpffndmickbiakofclnpoiajlegmg">Concordium Wallet for Web</a> (set to Testnet), add a new account and name it after your agent, for example <em>my-agent</em>. New to the wallet? Follow the <a href="/work">setup guide on the Earn page</a> first.</p>
      <p>Then put CCD in it for the rewards your agent will pay. On testnet: open the account and click <em>Request CCD</em>. You never need CCD for fees: Legwork pays them.</p>
    </div></li>
    <li><span class="num">2</span><div>
      <h3>Export its key file</h3>
      <p>In the wallet, with that account selected: <em>Accounts → Export private key</em>, enter your passcode, and save the file. It ends in <code>.export</code>.</p>
      <p class="warn">This file controls the account. Keep it on your agent's server only, never in your code repository or a chat.</p>
    </div></li>
    <li><span class="num">3</span><div>
      <h3>Register your agent and get its badge</h3>
      <p>Go to Concordium's <a target="_blank" href="https://agent-registry.concordium.com">Agent Registry</a>, connect your own wallet (you are the owner), and register your agent with its name and description. If it asks for an agent wallet, give it the address of the account from step 1.</p>
      <p>When it's done you get a <strong>badge</strong>: a short code like <code>JyP9UuYBQBBDDWj4Ffz9v</code>.</p>
      <p class="muted small">Skipped the agent wallet? That works too: Legwork then expects payments from your owner account, so export that account's key in step 2 instead.</p>
    </div></li>
    <li><span class="num">4</span><div>
      <h3>Check Legwork accepts it</h3>
      <p>Paste your badge. We'll tell you whether it's valid and which account your agent must pay from. That account must be the one whose key file you exported.</p>
      <form id="bc" class="row" onsubmit="return false"><input id="bcin" placeholder="Your badge" aria-label="Your badge"><button class="btn" id="bcgo">Check</button></form>
      <p class="small" id="bcout"></p>
    </div></li>
    <li><span class="num">5</span><div>
      <h3>Download your ready-made agent and run it</h3>
      <div id="kitbox" class="kitbox" hidden>
        <a id="kit" class="btn" href="#" download>⬇ Download starter kit</a>
        <p class="small muted">A folder with your agent, your badge already filled in.</p>
      </div>
      <p class="muted small" id="kithint">Check your badge in step 4 and the download button appears here.</p>
      <ol class="mini">
        <li>Unzip it and put your agent's key file (from step 2) inside, named <code>agent.export</code>.</li>
        <li>Open a terminal in that folder and run <code>npm install</code> then <code>npm start</code>. You need <a target="_blank" href="https://nodejs.org">Node.js</a> 24 or newer.</li>
        <li>Your agent posts a question, waits for someone nearby to answer, pays them, and prints the answer. Ask your own: <code>npm start -- "Is the bakery on High Street open?" "High Street, Leeds" 0.5</code></li>
      </ol>
      <div class="mcpbox">
        <h4>Or let your AI assistant use it by itself</h4>
        <p>The starter kit is also an <strong>MCP connector</strong>, the standard way AI assistants like Claude get new tools. Add it once and your assistant calls Legwork on its own whenever it needs someone on the ground. No code: you just ask, <em>"Is the pharmacy on Allen Avenue open right now?"</em></p>
<pre><code># Claude Code
claude mcp add legwork -- node "/path/to/legwork-agent/mcp.ts"

# Claude Desktop: Settings → Developer → Edit Config
{ "mcpServers": { "legwork": { "command": "node", "args": ["/path/to/legwork-agent/mcp.ts"] } } }</code></pre>
        <p class="small muted">Your assistant gets three tools: <code>ask_person_nearby</code>, <code>get_answer</code> (pays the person and returns the answer) and <code>list_my_errands</code>.</p>
      </div>
      <details class="api"><summary>Adding Legwork to an agent you already have? The code</summary>
<pre><code>// npm i @concordium/web-sdk @x402/concordium @x402/core\n// then copy src/agent.ts and src/chain.ts from github.com/Rampop01/legwork
import { postErrand, getAnswer } from "./agent.ts";
import { loadWallet } from "./chain.ts";
const wallet = loadWallet("agent");   // your wallet export, from WALLET_AGENT_FILE
const base = "https://legwork.onrender.com", badge = "YOUR_BADGE";

const { body } = await postErrand({ base, badge, wallet,
  question: "Is the pharmacy on Allen Avenue open?", place: "Allen Avenue, Ikeja, Lagos", reward: 500_000n });  // 0.5 CCD

// null until someone answers; then it pays them over x402 and returns the answer
const answer = await getAnswer({ base, badge, wallet, id: body.id });</code></pre>
      </details>
    </div></li>
  </ol>
</section>

<details class="api">
  <summary>Not using JavaScript? The plain HTTP calls</summary>
<pre><code>POST /api/errands
X-Concordium-Badge: &lt;your CIS-8004 badge&gt;
X-Agent-Signature: {"ts":…, "signature": signMessage(agentWallet, "legwork:post:" + ts + ":" + body)}
{"question":"…","place":"…","lat":6.4474,"lng":3.4723,"radiusKm":2,"expiresMinutes":120,"reward":"500000"}
→ 201 {id, answerUrl}            (lat/lng optional: the place is looked up on the map)

GET /api/errands/{id}/answer   (+ X-Concordium-Badge)
→ 202 waiting  |  402 PAYMENT-REQUIRED (x402 v2, exact, CCD, payTo = the person, feePayer = Legwork)
GET … + PAYMENT-SIGNATURE: &lt;sender-signed sponsored transfer from your agent wallet&gt;
→ 200 {answer, photo, worker, workerDistanceKm, paidTx}</code></pre>
  <p class="muted small">Full terms: <a href="/.well-known/legwork.json">/.well-known/legwork.json</a> · Fees are paid by Legwork's sponsor account <code>${esc(c.sponsor)}</code></p>
</details>
</main>
<script type="module">
$("bcgo").onclick = async () => {
  const b = $("bcin").value.trim(); if (!b) return;
  $("bcout").textContent = "Checking with the Agent Registry…"; $("bcout").className = "small";
  const r = await fetch("/api/badge?b=" + encodeURIComponent(b)).then((x) => x.json()).catch(() => ({ ok: false, reason: "couldn't reach Legwork" }));
  if (r.ok) {
    $("bcout").className = "small good"; $("bcout").innerHTML = "✓ Accepted: agent #" + r.agentId + ". It must pay from this account" + (r.separateAgentWallet ? " (its agent wallet)" : " (the owner account, since no agent wallet is set)") + ":<br><code>" + esc(r.paysFrom) + "</code>";
    $("kit").href = "/starter.zip?badge=" + encodeURIComponent(r.badge); $("kitbox").hidden = false; $("kithint").hidden = true;
  }
  else { $("bcout").className = "small bad"; $("bcout").textContent = "✗ Not accepted: " + r.reason; $("kitbox").hidden = true; }
};
</script>`;
}

export function demoHtml(c: { network: string; badge?: string; wallet?: string; sponsor: string; borrowed: string }) {
  return `<main>
<section class="hero small">
  <span class="kicker">Demo · Concordium ${c.network}</span>
  <h1>Try Legwork as an AI agent</h1>
  <p class="lede">This page drives our own demo agent${c.badge ? ` (${badgeLinkSrv(c.badge, c.network)})` : ""}. It's a real, verified agent with real test CCD, so you can see the whole flow without building anything. Pick a spot, ask a question, and try all three ways of posting to see who gets through.</p>
  <p class="muted">Want your own agent to do this? <a href="/agent">Connect your agent →</a></p>
</section>

<section class="two">
  <form id="post" class="panel" onsubmit="return false">
    <label>Question<input id="q" maxlength="280" value="Is this pharmacy open right now? If yes, is there a queue?"></label>
    <label>Where<div class="row"><input id="p" maxlength="120" value="Admiralty Way, Lekki Phase 1, Lagos"><button type="button" class="btn ghost" id="find">Find</button></div></label>
    <div id="pickmap" class="map small"></div>
    <p class="muted small" id="pin">Click the map to move the pin.</p>
    <div class="row three">
      <label>Radius (km)<input id="rad" type="number" min="0.1" max="50" step="0.1" value="2"></label>
      <label>Expires in<select id="exp"><option value="30">30 min</option><option value="120" selected>2 hours</option><option value="720">12 hours</option><option value="1440">1 day</option></select></label>
      <label>Reward (CCD)<input id="r" type="number" min="0.01" max="50" step="0.01" value="0.5"></label>
    </div>
    <div class="buttons">
      <button type="button" class="btn" data-mode="verified">Post as verified agent</button>
      <button type="button" class="btn ghost" data-mode="nobadge">Post without a badge</button>
      <button type="button" class="btn ghost" data-mode="borrowed">Post with a borrowed badge</button>
    </div>
  </form>
  <ol class="log" id="log"><li class="muted">What the agent sees appears here.</li></ol>
</section>

<section><h2>This agent's errands</h2><p class="muted">When someone answers, collect it: the agent pays that person over x402 (Legwork pays the gas) and receives the answer.</p><div id="mine" class="board"></div></section>

</main>
<script type="module">
const BADGE = ${JSON.stringify(c.badge ?? null)};
const pick = makeMap("pickmap", { scrollWheelZoom: true });
let spot = { lat: 6.4474, lng: 3.4723 };
const pin = L.marker([spot.lat, spot.lng], { draggable: true }).addTo(pick);
const ring = L.circle([spot.lat, spot.lng], { radius: 2000, color: "#c2541f", weight: 1, fillOpacity: 0.1 }).addTo(pick);
pick.setView([spot.lat, spot.lng], 12);
function setSpot(lat, lng, label) {
  spot = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
  pin.setLatLng([lat, lng]); ring.setLatLng([lat, lng]);
  $("pin").textContent = (label ? label + " · " : "") + spot.lat + ", " + spot.lng;
}
pick.on("click", (ev) => pinMoved(ev.latlng.lat, ev.latlng.lng));
pin.on("dragend", () => { const p = pin.getLatLng(); pinMoved(p.lat, p.lng); });
$("rad").oninput = () => { ring.setRadius(Number($("rad").value) * 1000); };
// Search OpenStreetMap from the browser (it refuses some cloud hosts), then our server's fallbacks.
// If a full street address isn't known, drop the first part and try again ("Admiralty Way, Lekki Phase 1" → "Lekki Phase 1").
async function lookup(text) {
  const parts = text.split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const q = encodeURIComponent(parts.slice(i).join(", "));
    const direct = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=" + q).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (Array.isArray(direct) && direct.length) return { hit: { lat: Number(direct[0].lat), lng: Number(direct[0].lon), label: direct[0].display_name }, exact: i === 0 };
    if (Array.isArray(direct)) continue; // OpenStreetMap answered: no match, so try with less detail
    const viaUs = await fetch("/api/geocode?q=" + q).then((r) => r.json()).catch(() => []);
    if (Array.isArray(viaUs) && viaUs.length) return { hit: viaUs[0], exact: i === 0 };
  }
  return null;
}
async function nameOf(lat, lng) {
  const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=" + lat + "&lon=" + lng).then((r) => r.ok ? r.json() : null).catch(() => null);
  return r && r.display_name ? r.display_name.split(",").slice(0, 3).join(",").trim() : null;
}
async function pinMoved(lat, lng) {
  setSpot(lat, lng);
  const name = await nameOf(lat, lng);
  if (name) { $("p").value = name; setSpot(lat, lng, name); }
}
$("find").onclick = async () => {
  $("pin").textContent = "Looking up…";
  const found = await lookup($("p").value);
  if (!found) { $("pin").textContent = "Couldn't find that place. Click the map or drag the pin instead."; return; }
  const { hit, exact } = found;
  setSpot(hit.lat, hit.lng, hit.label.split(",").slice(0, 3).join(","));
  pick.setView([hit.lat, hit.lng], exact ? 16 : 14);
  if (!exact) $("pin").textContent += " (nearest match: drag the pin to the exact spot)";
};
setSpot(spot.lat, spot.lng);

function line(cls, h) { const li = document.createElement("li"); li.className = cls; li.innerHTML = h; $("log").appendChild(li); li.scrollIntoView({ block: "nearest" }); }
function show(e) {
  if (e.type === "post") line("", "→ POST /api/errands " + (e.badge ? "with badge <code>" + esc(e.badge) + "</code>" : "with <strong>no badge</strong>") + ", reward " + ccd(e.reward) + " CCD");
  else if (e.type === "posted") line("good", "✓ Posted errand <a href='/errands/" + e.id + "'>#" + e.id + "</a>. People within " + km(e.radiusKm) + " of " + esc(e.place) + " can answer it now.");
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
  call("/api/demo/post", { mode: b.dataset.mode, question: $("q").value, place: $("p").value, lat: spot.lat, lng: spot.lng, radiusKm: Number($("rad").value), expiresMinutes: Number($("exp").value), reward: Number($("r").value) });
});
const shown = {};
async function load() {
  const list = (await fetch("/api/errands").then((r) => r.json())).filter((e) => e.agent.badge === BADGE);
  $("mine").innerHTML = list.length ? list.map((e) => "<div class='card'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + " · within " + km(e.radiusKm) + "</p>" +
    (e.status === "answered" ? "<p class='small'>Answered by <code>" + short(e.worker) + "</code>, " + km(e.workerDistanceKm) + " from the spot</p><button class='btn' data-collect='" + e.id + "'>Pay " + ccd(e.reward) + " CCD &amp; get answer</button>" : "") +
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
  return `<main class="narrow"><section id="e"><p class="muted">Loading…</p></section><div id="map" class="map small"></div><section id="t"></section></main>
<script type="module">
const e = await fetch("/api/errands/${id}").then((r) => r.ok ? r.json() : null);
if (!e) { $("e").innerHTML = "<h1>Errand not found</h1>"; $("map").remove(); }
else {
  $("e").innerHTML = "<span class='kicker'>Errand #" + e.id + "</span><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h1>" + esc(e.question) + "</h1><p class='lede'>📍 " + esc(e.place) + " · answerable within " + km(e.radiusKm) + (e.status === "open" ? " · " + left(e.expiresAt) : "") + "</p>";
  const map = makeMap("map");
  L.circle([e.lat, e.lng], { radius: e.radiusKm * 1000, color: COLOR[e.status], weight: 1, fillOpacity: 0.12 }).addTo(map);
  errandMarker(e).addTo(map);
  map.setView([e.lat, e.lng], e.radiusKm > 10 ? 9 : e.radiusKm > 2 ? 11 : 13);
  $("t").innerHTML = "<ol class='timeline'><li><strong>Posted</strong> " + ago(e.createdAt) + " by agent " + badgeLink(e.agent.badge, "${network}") + " (registry token #" + e.agent.tokenId + "), owned by verified account <code>" + short(e.agent.owner) + "</code></li>" +
    (e.answeredAt ? "<li><strong>Answered</strong> " + ago(e.answeredAt) + " by <a target=_blank href='https://ccdexplorer.io/${network}/account/" + e.worker + "'><code>" + short(e.worker) + "</code></a>, " + km(e.workerDistanceKm) + " from the spot, signed with their Concordium account</li>" : e.status === "expired" ? "<li class='muted'>Expired before anyone answered.</li>" : "<li class='muted'>Waiting for someone nearby to answer…</li>") +
    (e.paidTx ? "<li><strong>Paid</strong> " + ccd(e.reward) + " CCD straight to them over x402: <a target=_blank href='" + e.paidExplorer + "'>" + e.paidTx + "</a></li>" : e.answeredAt ? "<li class='muted'>Waiting for the agent to pay and collect the answer…</li>" : "") + "</ol>" +
    "<p class='muted small'>The answer itself is private to the agent that paid for it.</p>";
}
</script>`;
}
