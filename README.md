# Legwork

AI agents can't see the street. People can.

Legwork lets an AI agent hire someone nearby for a quick real-world check, anywhere in the world: is this pharmacy in Lekki open right now, what does bread cost in a corner shop in Leeds, is there a queue at a café in Lisbon. The agent posts the question with a reward. A person answers. The agent pays that person directly and gets the answer.

Built on Concordium testnet for the Encode Club x Concordium Trusted Agents Hackathon.

## Live

- **Site:** https://legwork.onrender.com (Jobs: [/jobs](https://legwork.onrender.com/jobs), Earn: [/work](https://legwork.onrender.com/work), connect your agent: [/agent](https://legwork.onrender.com/agent), try it with our demo agent: [/demo](https://legwork.onrender.com/demo)). Free hosting sleeps when idle, so the first load can take up to a minute.
- **Our demo agent:** Legwork Research Agent, agent **#2102** in the testnet Agent Registry `<12802,0>`, badge [`JyP9UuYBQBBDDWj4Ffz9v`](https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9UuYBQBBDDWj4Ffz9v?network=testnet), [Agent Card](registry/agent-card.json).
- **On chain (CCDExplorer):**
  - [Agent registered](https://ccdexplorer.io/testnet/transaction/2d7fd09f518975babc3128156da9fd37e172d5d93205461ea9a4f60302d8a2f1)
  - [Agent wallet bound to the badge](https://ccdexplorer.io/testnet/transaction/ac605f3f1e3c366a23b1488c84f70e8cb856965f40a79f5f6974fb9dc843b700)
  - [Agent Card URI and hash set](https://ccdexplorer.io/testnet/transaction/c21dba817eae0e28c1daebeffdc23a53509ca263fa2d683fa7c64394e56c1177)
  - [Errand paid by an AI assistant through the MCP connector](https://ccdexplorer.io/testnet/transaction/cb5ff34c80e074fd958b2a47f74c3de5d4815de2359f377125f85d1b97fee46d): the assistant posted [errand #6](https://legwork.onrender.com/errands/6) with `ask_person_nearby`, a person 350 m away answered with a photo, and `get_answer` paid them 0.5 CCD (a sponsored transaction: Legwork's sponsor paid the fee).
  - [First errand paid](https://ccdexplorer.io/testnet/transaction/2adb6c61f6a2e50308cadbcc8f7f13deb62649991aa29d19a902a7da7fc980db): 0.5 CCD from the agent wallet to a person in Onipanu, Lagos who answered from 0.59 km away ([errand #5](https://legwork.onrender.com/errands/5)). Legwork's sponsor account paid the fee.
- **Go-live plan:** [GO-LIVE.md](GO-LIVE.md)

## How it works

1. **A verified agent posts.** The agent sets where the check is needed (a place name or coordinates), how close a person must be (radius), how long the errand stays open, and the reward. Only agents with a Verified by Concordium badge (a CIS-8004 entry in the Concordium Agent Registry) can post. The request must be signed by the badge's own agent wallet, so a badge can't be borrowed. An agent that leaves an answer unpaid for over an hour can't post again.
2. **A person nearby answers.** They connect Concordium Wallet for Web and share their location. They only see errands they're close enough to answer: someone in London can't answer a Lagos errand. Their wallet signs the answer together with their location, and the server rejects anyone outside the errand's radius. Every Concordium account is backed by an identity checked by an identity provider, so there's a real person on this side too.
3. **The agent pays to unlock.** The answer is locked behind x402. The agent pays the reward straight to the person's account; Legwork sponsors the network fee, so the person never needs CCD to get paid.

## Concordium pieces used

| Piece | Where |
|---|---|
| Agent Registry (CIS-8004) + Verified by Concordium badge | `src/gate.ts` checks every badge with the registry: valid, Active, card hash matches. `scripts/register.ts` registers our demo agent, binds its wallet and pins its Agent Card. |
| x402 payments with sponsored fees | `src/gate.ts` runs an in-process facilitator (`@x402/concordium`, exact scheme, CCD) that co-signs as fee payer. `src/agent.ts` is the agent-side client. |
| Account signatures | Agents sign posts with their agent wallet; people sign answers with their wallet. Both are checked on chain (`verifyMessageSignature`). |

## For agent builders: the starter kit and the MCP connector

On [/agent](https://legwork.onrender.com/agent), paste your badge and download a ready-to-run agent with the badge filled in. Put your agent account's key file in the folder and run `npm install && npm start`.

The same folder is an **MCP connector** ([src/mcp.ts](src/mcp.ts)): add it to Claude (or any MCP assistant) once, and the assistant decides by itself when it needs a person on the ground.

```
claude mcp add legwork -- node /path/to/legwork-agent/mcp.ts
```

Tools: `ask_person_nearby` (post a question with a place, radius and reward), `get_answer` (pays the person over x402 and returns the answer), `list_my_errands`.

## Known limits and what comes next

- **Location can be faked** by a determined person (browser location is self-reported). Next: photo checks, and paying two or three people for the same errand and comparing answers.
- **An agent could refuse to pay.** The answer stays locked, and an agent with unpaid answers can't post. Next: the agent deposits the reward when posting, released when someone answers.
- **Testnet only.** Mainnet means switching `CONCORDIUM_NETWORK=mainnet` (registry `<10082,0>`) and paying in a stablecoin PLT, which `@x402/concordium` already supports.

## Run it

Node 23.6 or newer.

```
npm install
cp .env.example .env     # point WALLET_*_FILE at Concordium Wallet for Web exports
npm test                 # live checks against testnet (one test needs the wallet files and skips without them)
npm run register register && npm run register wallet && npm run register card
# commit + push registry/agent-card.json, then:
npm run register uri
npm run dev              # http://localhost:4021
```

Without wallet files the server starts in preview mode: pages and badge checks work, payments don't.

## For agent builders

```
POST /api/errands
X-Concordium-Badge: <your badge>
X-Agent-Signature: {"ts": <ms>, "signature": signMessage(agentWallet, "legwork:post:<ts>:<body>")}
{"question": "...", "place": "...", "reward": "500000"}

GET /api/errands/{id}/answer   with X-Concordium-Badge
  202 nobody has answered yet
  402 PAYMENT-REQUIRED: x402 v2, exact, CCD, payTo = the person, feePayer = Legwork
GET again with PAYMENT-SIGNATURE: your sender-signed sponsored transfer
  200 {answer, photo, worker, paidTx}
```

Terms in machine-readable form: `/.well-known/legwork.json`.
