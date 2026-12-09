// Puts the Legwork demo agent in the Concordium Agent Registry (CIS-8004).
// The owner (a person with a verified Concordium identity) signs; the agent signs once to prove its wallet.
//   node --env-file=.env scripts/register.ts register   mint the agent NFT (the badge) to the owner
//   node --env-file=.env scripts/register.ts wallet     bind the agent account as the agent wallet
//   node --env-file=.env scripts/register.ts card       write registry/agent-card.json (commit + push it)
//   node --env-file=.env scripts/register.ts uri        pin the published card URL + SHA-256 on chain
//   node --env-file=.env scripts/register.ts show       print the registry record and the badge check
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { NET_NAME, NETWORK, REGISTRY, explorerTx, loadWallet } from "../src/chain.ts";
import { checkBadge, mcp, simulate, submit } from "../src/registry.ts";

const AGENT_FILE = "registry/agent.json";
const CARD_FILE = "registry/agent-card.json";
const REPO = process.env.GITHUB_REPO ?? "Rampop01/legwork";
const CARD_URI = process.env.CARD_URI ?? `https://raw.githubusercontent.com/${REPO}/main/${CARD_FILE}`;
const SITE = process.env.PUBLIC_URL ?? "https://legwork.onrender.com";

const owner = loadWallet("owner");
const agent = loadWallet("agent");
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const saved = () => JSON.parse(readFileSync(AGENT_FILE, "utf8")) as { tokenId: string; badge: string };

async function send(label: string, built: any) {
  const sim = await simulate(owner, built);
  if (!sim.ok) throw new Error(`${label} would be rejected: ${JSON.stringify(sim.reason, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  const r = await submit(owner, built);
  console.log(`${label}: ${explorerTx(r.hash)}`);
  return r;
}

const cmd = process.argv[2];
mkdirSync("registry", { recursive: true });

if (cmd === "register") {
  if (existsSync(AGENT_FILE)) throw new Error(`${AGENT_FILE} exists: the agent is already registered`);
  const r = await send("register", await mcp("build_register", { sender: owner.address, initial_metadata: [] }));
  // CIS-8004 Registered event: tag 0xf0, then 0x08, then the token id as u64 little-endian.
  const ev = r.summary.events.flatMap((e: any) => e.events ?? []).map((x: any) => x.toString()).find((x: string) => x.startsWith("f008"));
  if (!ev) throw new Error("no Registered event in the transaction; inspect it on CCDExplorer");
  const tokenId = Buffer.from(ev.slice(4, 20), "hex").readBigUInt64LE().toString();
  const { token_address } = await mcp("token_address", { contract_index: Number(REGISTRY.index), token_id: tokenId });
  writeFileSync(AGENT_FILE, JSON.stringify({ tokenId, badge: token_address, registry: `${NETWORK}:${REGISTRY.index}.${REGISTRY.subindex}`, owner: owner.address, wallet: agent.address, registerTx: r.hash }, null, 2) + "\n");
  console.log(`agent token ${tokenId}, badge ${token_address}`);
} else if (cmd === "wallet") {
  const { tokenId } = saved();
  const deadline_unix_ms = Date.now() + 10 * 60_000;
  const { bytes_hex: canonical_bytes_hex } = await mcp("set_agent_wallet_canonical_bytes", { token_id: tokenId, new_wallet: agent.address, deadline_unix_ms });
  // The contract wants the raw ed25519 signature over the canonical bytes (not the wallet's prefixed signMessage form).
  const sig = (await agent.signer.sign(new Uint8Array(Buffer.from(canonical_bytes_hex, "hex")).buffer))[0][0];
  await send("setAgentWallet", await mcp("build_set_agent_wallet", { token_id: tokenId, new_wallet: agent.address, deadline_unix_ms, signature_hex: sig, sender: owner.address }));
} else if (cmd === "card") {
  const { tokenId } = saved();
  const built = await mcp("build_agent_card", {
    name: "Legwork Research Agent",
    description: "A research agent that hires nearby people through Legwork for quick real-world checks (is a shop open, what does an item cost today). It posts errands under this Verified by Concordium badge and pays each person directly over x402 from its registered agent wallet; Legwork sponsors the gas.",
    skills: [
      { id: "hire-human-check", name: "Hire a human check", description: "Posts a real-world question with a CCD reward and pays the person who answers over x402.", tags: ["x402", "human-in-the-loop", "errands"] },
    ],
    agent_uri: CARD_URI,
    owner_account: owner.address,
    agent_wallet: agent.address,
    token_id: tokenId,
    provider: { organization: "Legwork", url: `https://github.com/${REPO}` },
    documentation_url: `https://github.com/${REPO}`,
  });
  const card = JSON.parse(built.agent_card_json ?? JSON.stringify(built.agent_card ?? built));
  card.x402Support = true;
  card.services = [{ name: "legwork-agent-console", endpoint: `${SITE}/agent`, version: "1" }];
  const body = JSON.stringify(card, null, 2) + "\n";
  writeFileSync(CARD_FILE, body);
  console.log(`wrote ${CARD_FILE} sha256 ${sha256(body)}. Commit and push it, then run: register.ts uri`);
} else if (cmd === "uri") {
  const local = readFileSync(CARD_FILE, "utf8");
  const published = await (await fetch(CARD_URI, { cache: "no-store" })).text();
  if (sha256(published) !== sha256(local)) throw new Error(`published card at ${CARD_URI} differs from ${CARD_FILE}; push it and wait a few minutes for the CDN`);
  const q = new URLSearchParams({ metadata_hash_hex: sha256(local), agent_uri: CARD_URI, sender: owner.address, network: NET_NAME });
  const r = await fetch(`https://agent-registry-mcp.concordium.com/v1/build-set-agent-uri/${saved().badge}?${q}`);
  if (!r.ok) throw new Error(`build-set-agent-uri: ${r.status} ${await r.text()}`);
  await send("setAgentURI", await r.json());
} else if (cmd === "show") {
  const { tokenId, badge } = saved();
  console.log(await mcp("agent_of", { token_id: tokenId }));
  const b = await checkBadge(badge);
  console.log({ badge, badge_valid: b.badge_valid, issues: b.issues });
} else {
  console.log("usage: register.ts register|wallet|card|uri|show");
}
process.exit(0);
