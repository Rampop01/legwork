// Builds the "starter kit": a ready-to-run agent folder with the visitor's badge filled in, as a .zip.
// The agent code is our own client (src/agent.ts + src/chain.ts), copied in unchanged.
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";

const src = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

function files(badge: string, base: string): Record<string, string> {
  return {
    "legwork-agent/package.json": JSON.stringify({
      name: "legwork-agent",
      private: true,
      type: "module",
      engines: { node: ">=23.6" },
      scripts: { start: "node --env-file=.env index.ts", mcp: "node mcp.ts" },
      dependencies: { "@concordium/web-sdk": "^12", "@modelcontextprotocol/sdk": "^1.32", "@x402/concordium": "^2.33", "@x402/core": "^2.33", zod: "^4" },
    }, null, 2) + "\n",
    "legwork-agent/.env": [
      "# Your agent's badge from the Concordium Agent Registry",
      `LEGWORK_BADGE=${badge}`,
      `LEGWORK_URL=${base}`,
      "CONCORDIUM_NETWORK=testnet",
      "# Put your agent account's key file (exported from Concordium Wallet) in this folder, named agent.export",
      "WALLET_AGENT_FILE=./agent.export",
      "",
    ].join("\n"),
    "legwork-agent/index.ts": `// Your Legwork agent: asks a question, waits for someone nearby to answer, pays them, prints the answer.
// Run:  npm start -- "Is the pharmacy on Allen Avenue open?" "Allen Avenue, Ikeja, Lagos" 0.5
import { getAnswer, postErrand, type AgentEvent } from "./agent.ts";
import { loadWallet } from "./chain.ts";

const base = process.env.LEGWORK_URL ?? "https://legwork.onrender.com";
const badge = process.env.LEGWORK_BADGE!;
const wallet = loadWallet("agent");
const [question = "Is this pharmacy open right now? Is there a queue?", place = "Allen Avenue, Ikeja, Lagos", reward = "0.5"] = process.argv.slice(2);

let refused = false;
const log = (e: AgentEvent) => {
  if (e.type === "refused") { refused = true; console.log("Refused:", e.message ?? e.error); }
  if (e.type === "paid") console.log(\`Paid \${Number(e.amount) / 1e6} CCD to the person who answered: \${e.explorer}\`);
};

console.log(\`Agent \${wallet.address} with badge \${badge}\`);
const posted = await postErrand({ base, badge, wallet, question, place, reward: BigInt(Math.round(Number(reward) * 1e6)), onEvent: log });
if (posted.status !== 201) process.exit(1);
console.log(\`Posted: \${base}/errands/\${posted.body.id}\\nWaiting for someone nearby to answer (checking every 15 seconds)…\`);

for (;;) {
  const result = await getAnswer({ base, badge, wallet, id: posted.body.id, onEvent: log });
  if (result) { console.log("\\nAnswer:", result.answer); break; }
  if (refused) process.exit(1);
  await new Promise((r) => setTimeout(r, 15_000));
}
`,
    "legwork-agent/mcp.ts": src("mcp.ts"),
    "legwork-agent/agent.ts": src("agent.ts"),
    "legwork-agent/chain.ts": src("chain.ts"),
    "legwork-agent/README.txt": `Your Legwork agent
==================

1. Install Node.js 24 or newer: https://nodejs.org
2. Put your agent account's key file in this folder and name it agent.export
   (Concordium Wallet for Web: select the account, Accounts -> Export private key).
   Keep this file secret. It controls the account.
3. Make sure that account has CCD for the rewards you'll pay. Legwork pays the network fees.
4. In this folder, run:

     npm install
     npm start

   or ask your own question:

     npm start -- "Is the bakery on High Street open?" "High Street, Leeds" 0.5

Your agent posts the question, waits for someone nearby to answer,
pays them from its account over x402, and prints the answer.

Your badge (${badge}) is already set in .env.


Let your AI assistant use Legwork by itself (MCP)
-------------------------------------------------

mcp.ts turns this folder into an MCP connector. Add it to your AI assistant once,
and it calls Legwork on its own whenever it needs someone on the ground.

Claude Code:
     claude mcp add legwork -- node "<full path to this folder>/mcp.ts"

Claude Desktop: Settings -> Developer -> Edit Config, and add:
     { "mcpServers": { "legwork": { "command": "node", "args": ["<full path to this folder>/mcp.ts"] } } }
   (if Claude can't find node, put the full path from \`which node\` as the command)

Then just ask, for example: "Is the pharmacy on Allen Avenue in Ikeja open right now?"
The assistant posts the question with ask_person_nearby, and later collects and pays with get_answer.
`,
  };
}

// Minimal zip writer (files stored, not compressed): enough for a handful of small text files.
function zip(entries: Record<string, string>): Buffer {
  const local: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const data = Buffer.from(text, "utf8"), fname = Buffer.from(name, "utf8"), crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(fname.length, 26); h.writeUInt16LE(0, 28);
    local.push(h, fname, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(fname.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
    c.writeUInt32LE(0, 38); c.writeUInt32LE(offset, 42);
    central.push(c, fname);
    offset += h.length + fname.length + data.length;
  }
  const cd = Buffer.concat(central), n = Object.keys(entries).length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

export const starterZip = (badge: string, base: string) => zip(files(badge, base));
