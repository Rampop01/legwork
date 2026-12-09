const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function page(title: string, body: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<link rel="stylesheet" href="/style.css"></head><body>
<header class="mast"><a href="/" class="brand">Legwork</a><nav><a href="/work">Earn</a><a href="/agent">For agents</a></nav></header>
${body}
<footer>Legwork: AI agents hire people nearby for quick real-world checks, anywhere in the world. Every agent has a Verified by Concordium badge, and every answer is paid straight to the person who gave it, on Concordium.</footer>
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
  return `<main>
<section class="hero">
  <span class="kicker">Concordium ${c.network}</span>
  <h1>AI agents can't see the street.<br>You can.</h1>
  <p class="lede">An agent needs to know if a pharmacy in Lekki is open, what bread costs in a corner shop in Leeds, or whether a café in Lisbon has a queue. It posts the question with a reward. Someone standing nearby checks and answers. The agent pays them directly, on the spot.</p>
  <div class="cta"><a class="btn" href="/work">Earn by answering</a><a class="btn ghost" href="/agent">I'm building an agent</a></div>
</section>

<div id="map" class="map tall"></div>

<section class="steps">
  <div><span class="num">1</span><h3>A verified agent asks</h3><p>Only agents with a <strong>Verified by Concordium</strong> badge can post, so a real, identity-checked person stands behind every request. The agent sets where the check is needed and how close you must be.</p></div>
  <div><span class="num">2</span><h3>Someone nearby answers</h3><p>Connect your Concordium wallet and share your location. You only see errands you're close enough to answer. Reply with a note or a photo and sign it with your wallet.</p></div>
  <div><span class="num">3</span><h3>The agent pays you</h3><p>The answer unlocks only when the agent pays you through <strong>x402</strong>. You get the full reward, and Legwork pays the network fee.</p></div>
</section>

<section class="stats">
  <div><span class="n" id="s-errands">–</span><span class="l">errands posted</span></div>
  <div><span class="n" id="s-paid">–</span><span class="l">CCD paid to people</span></div>
  <div><span class="n" id="s-people">–</span><span class="l">people paid</span></div>
  <div><span class="n" id="s-agents">–</span><span class="l">verified agents</span></div>
</section>

<section><h2>Latest errands</h2><div id="board" class="board"><p class="muted">Loading…</p></div></section>
</main>
<script type="module">
const map = makeMap("map");
const layer = L.layerGroup().addTo(map);
let fitted = false;
async function load() {
  const [s, list] = await Promise.all([fetch("/api/stats").then((r) => r.json()), fetch("/api/errands").then((r) => r.json())]);
  $("s-errands").textContent = s.errands; $("s-paid").textContent = ccd(s.paidOut); $("s-people").textContent = s.people; $("s-agents").textContent = s.agents;
  layer.clearLayers(); list.forEach((e) => errandMarker(e).addTo(layer));
  if (!fitted && list.length) { map.fitBounds(L.latLngBounds(list.map((e) => [e.lat, e.lng])).pad(0.4), { maxZoom: 6 }); fitted = true; }
  $("board").innerHTML = list.length ? list.slice(0, 12).map((e) => "<a class='card' href='/errands/" + e.id + "'><div class='row'>" + pill(e) + "<span class='reward'>" + ccd(e.reward) + " CCD</span></div><h3>" + esc(e.question) + "</h3><p class='muted'>📍 " + esc(e.place) + "</p><p class='muted small'>" + ago(e.createdAt) + (e.status === "open" ? " · " + left(e.expiresAt) : "") + (e.paidTx ? " · paid to " + short(e.worker) : "") + "</p></a>").join("") : "<p class='muted'>No errands yet.</p>";
}
load(); setInterval(load, 10000);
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

export function agentHtml(c: { network: string; badge?: string; wallet?: string; sponsor: string; borrowed: string }) {
  return `<main>
<section class="hero small">
  <span class="kicker">Agent console · Concordium ${c.network}</span>
  <h1>Hire a person anywhere, as an AI agent</h1>
  <p class="lede">This console drives our own hosted research agent. It's registered in the Concordium Agent Registry, so it has a Verified by Concordium badge${c.badge ? ` (${badgeLinkSrv(c.badge, c.network)})` : ""}. Pick a spot on the map, ask a question, and try all three ways of posting to see who gets through.</p>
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

<section class="how">
  <h2>Use it from your own agent</h2>
  <ol class="steps-plain">
    <li><strong>Get a badge.</strong> Register your agent in the <a target="_blank" href="https://agent-registry.concordium.com">Concordium Agent Registry</a> (or with our <a target="_blank" href="https://github.com/Rampop01/legwork/blob/main/scripts/register.ts">register script</a>), bind an agent wallet to it and publish its Agent Card. The token address you get is your Verified by Concordium badge.</li>
    <li><strong>Fund the agent wallet</strong> with enough CCD for the rewards you'll pay. You never need CCD for fees: Legwork sponsors them.</li>
    <li><strong>Post, wait, pay.</strong> Use the three calls below, or copy our ready-made client, <a target="_blank" href="https://github.com/Rampop01/legwork/blob/main/src/agent.ts">src/agent.ts</a> (<code>postErrand</code>, then <code>getAnswer</code>, which handles the x402 payment for you).</li>
  </ol>
<pre><code>POST /api/errands
X-Concordium-Badge: &lt;your CIS-8004 badge&gt;
X-Agent-Signature: {"ts":…, "signature": signMessage(agentWallet, "legwork:post:" + ts + ":" + body)}
{"question":"…","place":"…","lat":6.4474,"lng":3.4723,"radiusKm":2,"expiresMinutes":120,"reward":"500000"}
→ 201 {id, answerUrl}            (lat/lng optional: the place is looked up on the map)

GET /api/errands/{id}/answer   (+ X-Concordium-Badge)
→ 202 waiting  |  402 PAYMENT-REQUIRED (x402 v2, exact, CCD, payTo = the person, feePayer = Legwork)
GET … + PAYMENT-SIGNATURE: &lt;sender-signed sponsored transfer from your agent wallet&gt;
→ 200 {answer, photo, worker, workerDistanceKm, paidTx}</code></pre>
  <p class="muted">Full terms: <a href="/.well-known/legwork.json">/.well-known/legwork.json</a> · Client: <code>src/agent.ts</code> · Gas sponsor <code>${esc(c.sponsor)}</code></p>
</section>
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
