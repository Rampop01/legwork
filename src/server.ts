import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { AccountAddress } from "@concordium/web-sdk";
import { NETWORK, NET_NAME, REGISTRY, WALLET_PROXY, explorerAccount, explorerTx, hasWallet, loadWallet } from "./chain.ts";
import { BADGE_HEADER, SIGNATURE_HEADER, createPayGate, resolveBadge, verifySigned } from "./gate.ts";
import { getAnswer, postErrand, postMessage, type AgentEvent } from "./agent.ts";
import { answerErrand, createErrand, getErrand, initStore, listErrands, markPaid, stats, unpaidCount, type Errand } from "./store.ts";
import { distanceKm, geocode, geocodeLoose, validLatLng } from "./geo.ts";
import { starterZip } from "./starter.ts";
import { agentsHtml, demoHtml, errandHtml, homeHtml, jobsHtml, page, workHtml } from "./views.ts";

const PORT = Number(process.env.PORT ?? 4021);
const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/$/, "");
const AGENT_BADGE = process.env.AGENT_BADGE;
const BORROWED_BADGE = process.env.BORROWED_BADGE ?? "JyP9WHRqdgpnQ3Ut26w9b"; // another project's real badge, for the "borrowed badge" demo
const MIN_REWARD = 10_000n, MAX_REWARD = 50_000_000n; // 0.01 – 50 CCD

// Preview mode: no keys configured. Pages and badge checks work; payments can't settle.
const PREVIEW = !hasWallet("sponsor");
const PREVIEW_SPONSOR = "4TptvmHb7wxdFDiyidcpPw8vPPaTqWyFqsyGxq2f3DBVFgamK8";
const sponsor = PREVIEW
  ? { address: PREVIEW_SPONSOR, accountAddress: AccountAddress.fromBase58(PREVIEW_SPONSOR), signer: { getSignatureCount: () => 1n, sign: async () => ({}) } as any }
  : loadWallet("sponsor");
const agentWallet = hasWallet("agent") ? loadWallet("agent") : null;
const gate = createPayGate(sponsor);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
// What a person signs: the errand, where they are, and a hash of their answer. Binds the answer to their location.
const answerMessage = (id: number, lat: number, lng: number, answer: string, photo: string | null) => `legwork:answer:${id}:${lat.toFixed(5)},${lng.toFixed(5)}:${sha256(answer + (photo ?? ""))}`;

function send(res: ServerResponse, status: number, body: string, type: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", ...headers });
  res.end(body);
}
const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => send(res, status, JSON.stringify(body, null, 2), "application/json", headers);
const html = (res: ServerResponse, title: string, body: string) => send(res, 200, page(title, body), "text/html; charset=utf-8");

async function readBody(req: IncomingMessage, limit = 900_000): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("body too large"), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString("utf8");
}
const header = (req: IncomingMessage, name: string) => { const v = req.headers[name]; return Array.isArray(v) ? v[0] : v; };

// What anyone may see about an errand. The answer and photo belong to the agent that paid for them.
const publicView = (e: Errand) => ({
  id: e.id, createdAt: e.createdAt, question: e.question, place: e.place, reward: e.reward,
  status: e.status === "open" && Date.parse(e.expiresAt) < Date.now() ? "expired" : e.status,
  lat: e.lat, lng: e.lng, radiusKm: e.radiusKm, expiresAt: e.expiresAt, workerDistanceKm: e.workerDistanceKm ?? null,
  agent: { badge: e.badge, tokenId: e.tokenId, owner: e.agentOwner },
  worker: e.worker ?? null, answeredAt: e.answeredAt ?? null,
  paidTx: e.paidTx ?? null, paidExplorer: e.paidTx ? explorerTx(e.paidTx) : null, paidAt: e.paidAt ?? null,
});

// POST /api/errands — only a badged agent, proving control of its badge's wallet, may post.
async function postErrandRoute(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req, 10_000);
  const badge = header(req, BADGE_HEADER)?.trim();
  const b = await resolveBadge(badge);
  if (!b.ok) return json(res, 403, { error: "badge_required", message: b.reason, register: "https://agent-registry.concordium.com" });

  let signed: { ts: number; signature: unknown };
  try { signed = JSON.parse(header(req, SIGNATURE_HEADER) ?? ""); } catch { return json(res, 403, { error: "signature_required", message: `Sign "legwork:post:<ts>:<body>" with the badge's agent wallet and send {ts, signature} in X-Agent-Signature.` }); }
  if (Math.abs(Date.now() - Number(signed.ts)) > 5 * 60_000) return json(res, 403, { error: "signature_expired" });
  if (!(await verifySigned(b.agent.wallet, postMessage(body, Number(signed.ts)), JSON.stringify(signed.signature)))) {
    return json(res, 403, { error: "not_badge_wallet", message: `This request wasn't signed by agent wallet ${b.agent.wallet}, which badge ${b.agent.badge} belongs to. A badge can't be borrowed.` });
  }
  if ((await unpaidCount(b.agent.badge)) > 0) return json(res, 403, { error: "unpaid_answers", message: "This agent has answers it hasn't paid for in over an hour. Pay for them before posting more." });

  let input: { question?: string; place?: string; reward?: string; lat?: number; lng?: number; radiusKm?: number; expiresMinutes?: number };
  try { input = JSON.parse(body); } catch { return json(res, 400, { error: "bad_json" }); }
  const question = String(input.question ?? "").trim(), place = String(input.place ?? "").trim();
  let reward: bigint;
  try { reward = BigInt(input.reward ?? "0"); } catch { return json(res, 400, { error: "bad_reward" }); }
  if (!question || question.length > 280) return json(res, 400, { error: "question must be 1–280 characters" });
  if (!place || place.length > 120) return json(res, 400, { error: "place must be 1–120 characters" });
  if (reward < MIN_REWARD || reward > MAX_REWARD) return json(res, 400, { error: `reward must be ${MIN_REWARD}–${MAX_REWARD} microCCD` });

  let { lat, lng } = input;
  if (!validLatLng(lat, lng)) {
    const hit = await geocodeLoose(place);
    if (!hit) return json(res, 400, { error: "unknown_place", message: `Couldn't find "${place}" on the map. Send lat and lng, or a more specific place.` });
    ({ lat, lng } = hit);
  }
  const radiusKm = Number(input.radiusKm ?? 2);
  if (!(radiusKm >= 0.1 && radiusKm <= 50)) return json(res, 400, { error: "radiusKm must be 0.1–50" });
  const minutes = Number(input.expiresMinutes ?? 120);
  if (!(minutes >= 5 && minutes <= 1440)) return json(res, 400, { error: "expiresMinutes must be 5–1440" });
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();

  const e = await createErrand({ badge: b.agent.badge, tokenId: b.agent.tokenId, agentOwner: b.agent.owner, agentWallet: b.agent.wallet, question, place, reward: reward.toString(), lat: lat!, lng: lng!, radiusKm, expiresAt });
  return json(res, 201, { ...publicView(e), url: `${PUBLIC_URL}/errands/${e.id}`, answerUrl: `${PUBLIC_URL}/api/errands/${e.id}/answer` });
}

// POST /api/errands/:id/submit — a person answers, signing with their Concordium account.
async function submitRoute(req: IncomingMessage, res: ServerResponse, id: number) {
  const body = await readBody(req);
  let input: { worker?: string; answer?: string; photo?: string | null; signature?: unknown; lat?: number; lng?: number; accuracyM?: number };
  try { input = JSON.parse(body); } catch { return json(res, 400, { error: "bad_json" }); }
  const e = await getErrand(id);
  if (!e) return json(res, 404, { error: "not_found" });
  if (e.status !== "open") return json(res, 409, { error: "already_answered" });
  if (Date.parse(e.expiresAt) < Date.now()) return json(res, 410, { error: "expired", message: "This errand has expired." });
  if (!validLatLng(input.lat, input.lng)) return json(res, 400, { error: "location_required", message: "Share your location to answer. Only people near the errand can answer it." });
  const away = distanceKm(input.lat!, input.lng!, e.lat, e.lng);
  if (away > e.radiusKm) return json(res, 403, { error: "too_far", message: `You're ${away.toFixed(1)} km from this errand. Only people within ${e.radiusKm} km can answer it.` });
  const worker = String(input.worker ?? ""), answer = String(input.answer ?? "").trim();
  const photo = input.photo && /^data:image\/(jpeg|png|webp);base64,/.test(input.photo) ? input.photo : null;
  try { AccountAddress.fromBase58(worker); } catch { return json(res, 400, { error: "bad_worker_address" }); }
  if (!answer || answer.length > 1000) return json(res, 400, { error: "answer must be 1–1000 characters" });
  if ([e.agentWallet, e.agentOwner, sponsor.address].includes(worker)) return json(res, 403, { error: "conflict_of_interest", message: "The agent's own accounts can't answer its errands." });
  if (!(await verifySigned(worker, answerMessage(id, input.lat!, input.lng!, answer, photo), JSON.stringify(input.signature)))) return json(res, 403, { error: "bad_signature" });
  const done = await answerErrand(id, { worker, answer, photo, lat: input.lat!, lng: input.lng!, distanceKm: Math.round(away * 100) / 100 });
  if (!done) return json(res, 409, { error: "already_answered" });
  return json(res, 200, publicView(done));
}

// GET /api/errands/:id/answer — the posting agent collects the answer by paying the person (x402).
const settling = new Set<number>();
async function answerRoute(req: IncomingMessage, res: ServerResponse, id: number) {
  const e = await getErrand(id);
  if (!e) return json(res, 404, { error: "not_found" });
  const badge = header(req, BADGE_HEADER)?.trim();
  if (badge !== e.badge) return json(res, 403, { error: "not_your_errand", message: "Only the agent that posted this errand can collect the answer." });
  if (e.status === "open") return json(res, 202, { status: "waiting", message: "Nobody has answered yet. Try again later." });
  if (e.status === "paid") return json(res, 410, { status: "paid", message: "Already paid; the answer was returned with the payment.", paidTx: e.paidTx });
  if (PREVIEW) return json(res, 503, { error: "preview_mode", message: "Payments are off until the sponsor wallet is configured." });
  if (settling.has(id)) return json(res, 409, { error: "payment_in_progress" });

  const b = await resolveBadge(badge);
  if (!b.ok) return json(res, 403, { error: "badge_rejected", message: b.reason });
  settling.add(id);
  try {
    const out = await gate.charge({
      paymentHeader: header(req, "payment-signature"),
      payer: b.agent.wallet,
      payTo: e.worker!,
      amount: BigInt(e.reward),
      resource: { url: `${PUBLIC_URL}/api/errands/${id}/answer`, description: `Answer to errand #${id}: ${e.question}`, mimeType: "application/json" },
    });
    if (out.kind === "quote") return json(res, 402, out.body, out.headers);
    if (out.kind === "refused") return json(res, out.status, out.body);
    await markPaid(id, out.settled.tx);
    return json(res, 200, { id, question: e.question, place: e.place, answer: e.answer, photo: e.photo, worker: e.worker, workerDistanceKm: e.workerDistanceKm ?? null, answeredAt: e.answeredAt, paidTx: out.settled.tx, explorer: out.settled.explorer }, { ...out.settled.headers, "legwork-receipt": out.settled.explorer });
  } finally {
    settling.delete(id);
  }
}

// Demo console: our own hosted, badged agent acts on the page's behalf, so judges can try every case.
let demoLast = 0;
async function demoRoute(req: IncomingMessage, res: ServerResponse, action: string) {
  if (Date.now() - demoLast < 3_000) return json(res, 429, { events: [{ type: "busy", message: "One moment, the agent is busy." }] });
  demoLast = Date.now();
  const events: AgentEvent[] = [];
  const onEvent = (e: AgentEvent) => events.push(e);
  const input = JSON.parse((await readBody(req, 10_000)) || "{}");
  try {
    if (action === "post") {
      const mode = String(input.mode ?? "verified");
      const reward = BigInt(Math.round(Number(input.reward ?? 0.5) * 1e6));
      const args = { base: PUBLIC_URL, question: String(input.question ?? ""), place: String(input.place ?? ""), lat: input.lat, lng: input.lng, radiusKm: input.radiusKm, expiresMinutes: input.expiresMinutes, reward, onEvent };
      if (mode === "nobadge") await postErrand(args);
      else if (!agentWallet || !AGENT_BADGE) throw new Error("the demo agent's wallet or badge isn't configured yet");
      else if (mode === "borrowed") await postErrand({ ...args, badge: BORROWED_BADGE, wallet: agentWallet });
      else await postErrand({ ...args, badge: AGENT_BADGE, wallet: agentWallet });
    } else if (action === "collect") {
      if (!agentWallet || !AGENT_BADGE) throw new Error("the demo agent's wallet or badge isn't configured yet");
      await getAnswer({ base: PUBLIC_URL, badge: AGENT_BADGE, wallet: agentWallet, id: Number(input.id), onEvent });
    }
  } catch (e) {
    events.push({ type: "error", message: (e as Error).message });
  }
  return json(res, 200, { events });
}

async function balance(addr: string) {
  try { const j: any = await (await fetch(`${WALLET_PROXY}/v0/accBalance/${addr}`)).json(); return String(j.finalizedBalance?.accountAmount ?? "0"); } catch { return null; }
}

const terms = () => ({
  legwork: "1",
  what: "AI agents hire nearby people for quick real-world checks. People answer; agents pay them directly per answer.",
  agents: {
    badge: { required: true, header: "X-Concordium-Badge", registry: `${NETWORK}:${REGISTRY.index}.${REGISTRY.subindex}`, standard: "CIS-8004", register: "https://agent-registry.concordium.com" },
    post: { method: "POST", path: "/api/errands", body: { question: "string ≤280", place: "string ≤120 (geocoded if lat/lng are missing)", lat: "number, optional", lng: "number, optional", radiusKm: "0.1–50, default 2", expiresMinutes: "5–1440, default 120", reward: "microCCD string" }, signature: "X-Agent-Signature: {ts, signature} where signature = signMessage(agentWallet, `legwork:post:${ts}:${body}`)" },
    collect: { method: "GET", path: "/api/errands/{id}/answer", payment: { protocol: "x402", version: 2, scheme: "exact", network: NETWORK, asset: "CCD", payTo: "the person who answered", gas: "sponsored by Legwork", feePayer: sponsor.address } },
    rules: ["Payments and signed posts must come from the badge's registered agent wallet.", "An agent with answers left unpaid for over an hour can't post new errands."],
  },
  people: { app: `${PUBLIC_URL}/work`, wallet: "Concordium Wallet for Web", location: "shared from your device when you answer; you can only answer errands within their radius", earn: "the full reward, paid straight to your account" },
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", PUBLIC_URL);
  const path = url.pathname;
  const method = req.method ?? "GET";
  try {
    if (path === "/healthz") return json(res, 200, { ok: true, preview: PREVIEW });
    if (path === "/style.css") return send(res, 200, readFileSync(new URL("./style.css", import.meta.url), "utf8"), "text/css");
    if (path === "/.well-known/legwork.json") return json(res, 200, terms());
    if (path === "/agents/agent-card.json" && existsSync(new URL("../registry/agent-card.json", import.meta.url))) return send(res, 200, readFileSync(new URL("../registry/agent-card.json", import.meta.url), "utf8"), "application/json");
    if (path === "/") return html(res, "Legwork", homeHtml({ network: NET_NAME }));
    if (path === "/jobs" || path === "/errands") return html(res, "Legwork · Jobs", jobsHtml({ network: NET_NAME }));
    if (path === "/work") return html(res, "Legwork · Earn", workHtml({ network: NET_NAME }));
    if (path === "/agent" || path === "/agents") return html(res, "Legwork · For agents", agentsHtml({ network: NET_NAME, sponsor: sponsor.address }));
    if (path === "/demo") return html(res, "Legwork · Demo", demoHtml({ network: NET_NAME, badge: AGENT_BADGE, wallet: agentWallet?.address, sponsor: sponsor.address, borrowed: BORROWED_BADGE }));
    const ep = path.match(/^\/errands\/(\d+)$/);
    if (ep) return html(res, `Legwork · Errand #${ep[1]}`, errandHtml(Number(ep[1]), NET_NAME));

    if (path === "/api/errands" && method === "POST") return await postErrandRoute(req, res);
    if (path === "/api/errands" && method === "GET") {
      const lat = Number(url.searchParams.get("lat")), lng = Number(url.searchParams.get("lng"));
      const here = url.searchParams.has("lat") && validLatLng(lat, lng);
      const list = (await listErrands(100)).map((e) => {
        const v: any = publicView(e);
        if (here) { v.distanceKm = Math.round(distanceKm(lat, lng, e.lat, e.lng) * 100) / 100; v.inRange = v.distanceKm <= e.radiusKm; }
        return v;
      });
      if (here) list.sort((a: any, b: any) => a.distanceKm - b.distanceKm);
      return json(res, 200, list);
    }
    if (path === "/starter.zip") {
      const b = String(url.searchParams.get("badge") ?? "").trim();
      if (!/^[1-9A-HJ-NP-Za-km-z]{10,60}$/.test(b)) return json(res, 400, { error: "badge_required", message: "Add ?badge=<your badge>" });
      res.writeHead(200, { "content-type": "application/zip", "content-disposition": 'attachment; filename="legwork-agent.zip"', "cache-control": "no-store" });
      return res.end(starterZip(b, PUBLIC_URL));
    }
    if (path === "/api/badge") {
      const b = String(url.searchParams.get("b") ?? "").trim().slice(0, 64);
      const r = await resolveBadge(b || undefined);
      return json(res, 200, r.ok ? { ok: true, badge: r.agent.badge, agentId: r.agent.tokenId, owner: r.agent.owner, paysFrom: r.agent.wallet, separateAgentWallet: r.agent.wallet !== r.agent.owner } : { ok: false, reason: r.reason });
    }
    if (path === "/api/geocode") {
      try { return json(res, 200, await geocode(String(url.searchParams.get("q") ?? "").slice(0, 200))); } catch (e) { return json(res, 502, { error: "geocoder_unavailable" }); }
    }
    const m = path.match(/^\/api\/errands\/(\d+)(\/submit|\/answer)?$/);
    if (m) {
      const id = Number(m[1]);
      if (!m[2] && method === "GET") { const e = await getErrand(id); return e ? json(res, 200, publicView(e)) : json(res, 404, { error: "not_found" }); }
      if (m[2] === "/submit" && method === "POST") return await submitRoute(req, res, id);
      if (m[2] === "/answer" && method === "GET") return await answerRoute(req, res, id);
    }
    if (path === "/api/stats") {
      const [s, agentBal, sponsorBal] = await Promise.all([stats(), agentWallet ? balance(agentWallet.address) : null, balance(sponsor.address)]);
      return json(res, 200, { network: NET_NAME, preview: PREVIEW, ...s, agent: agentWallet && { badge: AGENT_BADGE, wallet: agentWallet.address, balance: agentBal, explorer: explorerAccount(agentWallet.address) }, sponsor: { address: sponsor.address, balance: sponsorBal } });
    }
    const dm = path.match(/^\/api\/demo\/(post|collect)$/);
    if (dm && method === "POST") return await demoRoute(req, res, dm[1]);

    send(res, 404, "Not found", "text/plain");
  } catch (e: any) {
    console.error(e);
    if (!res.headersSent) json(res, e.status ?? 500, { error: e.status === 413 ? "too_large" : "internal", message: e.message });
  }
});

await initStore();
server.listen(PORT, () => console.log(`Legwork on ${PUBLIC_URL} (${NET_NAME}, ${process.env.DATABASE_URL ? "postgres" : "in-memory store"})${PREVIEW ? " PREVIEW MODE: no wallets set, payments will not settle" : ""}; sponsor ${sponsor.address}; agent ${agentWallet?.address ?? "none"}`));
