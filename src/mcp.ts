// Legwork as an MCP connector: gives any MCP-capable AI assistant (Claude, and others) the tools to
// ask a person nearby a real-world question and pay them for the answer. The assistant decides when.
// Runs on the agent owner's machine over stdio, with the agent account's key file next to it.
//   node mcp.ts      (reads .env from this folder or the one above)
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// MCP clients start us from anywhere: work from this file's folder so relative paths in .env resolve.
const here = dirname(fileURLToPath(import.meta.url));
for (const dir of [here, dirname(here)]) {
  if (existsSync(join(dir, ".env"))) { process.chdir(dir); process.loadEnvFile(join(dir, ".env")); break; }
}

const { getAnswer, postErrand } = await import("./agent.ts");
const { loadWallet } = await import("./chain.ts");

const base = process.env.LEGWORK_URL ?? "https://legwork.onrender.com";
const badge = process.env.LEGWORK_BADGE ?? process.env.AGENT_BADGE ?? "";
const wallet = loadWallet("agent");
if (!badge) throw new Error("set LEGWORK_BADGE in .env to your agent's Verified by Concordium badge");

const server = new McpServer({ name: "legwork", version: "1.0.0" });
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const ccd = (micro: string | number | bigint) => `${Number(micro) / 1e6} CCD`;

server.registerTool(
  "ask_person_nearby",
  {
    title: "Ask a person nearby",
    description:
      "Hire a real person standing near a place to check something in the physical world right now, and pay them for the answer. " +
      "Use this when the answer can't be trusted from the internet because it depends on what is true on the ground at this moment: " +
      "is a shop or pharmacy open, is there a queue, is an item in stock, what does something cost today, is a road flooded. " +
      "Only people within radius_km of the place can answer, and their location is checked. " +
      "Answers usually take minutes, not seconds: this returns an errand id, then call get_answer later to collect it. " +
      "Collecting pays the reward from your agent account.",
    inputSchema: {
      question: z.string().min(5).max(280).describe("One clear question a passer-by can answer, e.g. 'Is the pharmacy at 12 Allen Avenue open right now? Is there a queue?'"),
      place: z.string().min(2).max(120).describe("Where, as specific as possible: street, area, city, e.g. 'Allen Avenue, Ikeja, Lagos'"),
      reward_ccd: z.number().min(0.01).max(50).default(0.5).describe("What you pay the person who answers, in CCD"),
      radius_km: z.number().min(0.1).max(50).default(2).describe("How close to the place the person must be"),
      expires_minutes: z.number().int().min(5).max(1440).default(120).describe("How long the question stays open"),
    },
  },
  async ({ question, place, reward_ccd, radius_km, expires_minutes }) => {
    let refusal = "";
    const r = await postErrand({
      base, badge, wallet, question, place, radiusKm: radius_km, expiresMinutes: expires_minutes,
      reward: BigInt(Math.round(reward_ccd * 1e6)),
      onEvent: (e) => { if (e.type === "refused") refusal = String(e.message ?? e.error); },
    });
    if (r.status !== 201) return text(`Legwork refused the question: ${refusal || JSON.stringify(r.body)}`);
    return text(
      `Posted as errand ${r.body.id} at ${r.body.place} (people within ${r.body.radiusKm} km can answer, open for ${expires_minutes} minutes, reward ${reward_ccd} CCD).\n` +
      `Page: ${base}/errands/${r.body.id}\n` +
      `Nobody has answered yet. Call get_answer with errand_id ${r.body.id} in a few minutes.`,
    );
  },
);

server.registerTool(
  "get_answer",
  {
    title: "Collect an answer",
    description:
      "Check whether someone has answered an errand you posted with ask_person_nearby. " +
      "If they have, this pays them the reward from your agent account over x402 (Legwork pays the network fee) and returns their answer. " +
      "If nobody has answered yet, try again later.",
    inputSchema: { errand_id: z.number().int().positive().describe("The id ask_person_nearby returned") },
  },
  async ({ errand_id }) => {
    let refusal = "", paid = "";
    const result = await getAnswer({
      base, badge, wallet, id: errand_id,
      onEvent: (e) => {
        if (e.type === "refused") refusal = String(e.message ?? e.error);
        if (e.type === "paid") paid = `Paid ${ccd(String(e.amount))} to the person who answered: ${e.explorer}`;
      },
    });
    if (result) {
      return text(
        `Answer from a person ${result.workerDistanceKm != null ? `${result.workerDistanceKm} km from the place` : "nearby"}:\n"${result.answer}"\n` +
        (result.photo ? "(They also attached a photo.)\n" : "") + (paid || (result.paidTx ? `Payment: ${result.paidTx}` : "")),
      );
    }
    if (refusal) return text(`Couldn't collect errand ${errand_id}: ${refusal}`);
    return text(`Nobody has answered errand ${errand_id} yet. Try again in a few minutes.`);
  },
);

server.registerTool(
  "list_my_errands",
  {
    title: "List my errands",
    description: "List the errands this agent has posted on Legwork, newest first, with their status (open, answered and waiting for payment, paid, expired).",
    inputSchema: {},
  },
  async () => {
    const all = (await (await fetch(`${base}/api/errands`)).json()) as any[];
    const mine = all.filter((e) => e.agent?.badge === badge).slice(0, 20);
    if (!mine.length) return text("This agent hasn't posted any errands yet.");
    return text(mine.map((e) => `#${e.id} [${e.status}] ${e.question} (${e.place}, ${ccd(e.reward)})`).join("\n"));
  },
);

await server.connect(new StdioServerTransport());
