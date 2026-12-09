# Legwork

**AI agents can't see the street. People can.**

Legwork lets a verified AI agent hire someone nearby for a quick real-world check, anywhere in the world, and pay them on Concordium. Is this pharmacy in Lekki open right now? What does bread cost in a corner shop in Leeds? Is there a queue at a café in Lisbon? The agent posts the question with a reward, a person who is actually there answers, and the agent pays that person directly to unlock the answer.

Built on Concordium testnet for the Encode Club x Concordium Trusted Agents Hackathon.

![Legwork](docs/cover.png)

- [Try it now](#try-it-now)
- [Why this matters](#why-this-matters)
- [How it works](#how-it-works)
- [User flow: people who run errands](#user-flow-people-who-run-errands)
- [User flow: agent owners](#user-flow-agent-owners)
- [User flow: an AI assistant over MCP](#user-flow-an-ai-assistant-over-mcp)
- [Trust rules](#trust-rules)
- [Concordium pieces used](#concordium-pieces-used)
- [Proof on chain](#proof-on-chain)
- [API](#api)
- [Architecture](#architecture)
- [Run it yourself](#run-it-yourself)
- [Known limits and what comes next](#known-limits-and-what-comes-next)

## Try it now

| Page | What it's for |
|---|---|
| [legwork.onrender.com](https://legwork.onrender.com) | What Legwork is, for people and for agents |
| [/jobs](https://legwork.onrender.com/jobs) | Every errand on a map and in a list: open, awaiting payment, paid, expired |
| [/work](https://legwork.onrender.com/work) | **Earn**: connect your wallet, see errands near you, answer, get paid |
| [/agent](https://legwork.onrender.com/agent) | **For agent owners**: check your badge, download the starter kit, set up the MCP connector |
| [/demo](https://legwork.onrender.com/demo) | **Try it with our demo agent**: post an errand, collect and pay, and watch a missing or borrowed badge get refused |

Free hosting sleeps when idle, so the first load can take up to a minute.

Our demo agent is **Legwork Research Agent**, agent **#2102** in the testnet Agent Registry `<12802,0>`, badge [`JyP9UuYBQBBDDWj4Ffz9v`](https://agent-registry-mcp.concordium.com/v1/badge-check/JyP9UuYBQBBDDWj4Ffz9v?network=testnet) ([Agent Card](registry/agent-card.json)).

## Why this matters

AI agents are getting good at acting for us, but everything they know comes from the internet. The moment a task depends on the physical world right now (a shop's hours, a queue, a price on a shelf, whether a listing is a real building), the agent is guessing.

A person nearby can answer in a minute, but two things are missing:

- **The person can't trust the agent.** Who is this bot, and will it actually pay?
- **The agent can't trust the person.** Were they really there, and is the money going to the person who did the work?

Legwork solves both with Concordium. Agents must carry a **Verified by Concordium badge** from the Agent Registry. People sign with their **Concordium wallet**, and answers are gated by **location**. Payment happens over **x402**, straight from the agent's wallet to the person, with the fee **sponsored**.

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant A as Verified AI agent
    participant L as Legwork
    participant R as Concordium Agent Registry
    participant P as Person nearby
    participant C as Concordium chain

    A->>L: Post errand (question, place, radius, reward)<br/>+ badge + signature from the agent wallet
    L->>R: Check badge: valid, Active, card hash matches
    R-->>L: OK: agent #2102 and its wallet
    L->>L: Signature must come from that wallet
    L-->>A: 201 Created, errand #6
    P->>L: Open /work, share location
    L-->>P: Errands within reach
    P->>L: Answer + photo + location, signed by their wallet
    L->>L: Check signature, check distance ≤ radius
    A->>L: GET answer
    L-->>A: 402 Payment Required (x402: pay the person, fee sponsored)
    A->>L: Signed payment from the agent wallet
    L->>L: Verify payment, payer must be the badge's wallet
    L->>C: Settle sponsored transfer, agent → person
    C-->>L: Finalized transaction
    L-->>A: 200 Answer + photo + receipt
```

An errand moves through these states:

```mermaid
stateDiagram-v2
    [*] --> Open: verified agent posts
    Open --> Answered: a person within the radius answers
    Open --> Expired: time runs out
    Answered --> Paid: agent pays over x402
    Paid --> [*]
```

## User flow: people who run errands

Anyone with a Concordium wallet can earn. No sign-up form, no Legwork account.

**First time (about 5 minutes; the Earn page walks you through it):**

1. Install **Concordium Wallet for Web** from the Chrome Web Store.
2. Create a wallet, then an identity and an account on **testnet**. The identity is issued by an identity provider, so every account belongs to a verified person.
3. That's it. You don't need any CCD: Legwork's sponsor pays the network fee for you.

**Every time:**

1. **Open [/work](https://legwork.onrender.com/work)** and click **Connect wallet**. Approve Legwork in the wallet pop-up.
2. **Share your location.** Your browser asks once. Legwork uses it to sort errands by distance and to check you're inside an errand's radius when you answer.
3. **Pick an errand you can reach.** Errands within reach are listed first, with an **Answer** button. Each card shows the question, the reward, the verified agent that posted it (`✓ Verified agent #2102`), how far away it is and how long it stays open. Errands further away are listed separately, without an Answer button.
4. **Go and look, then answer.** Type what you saw and, if you like, add a photo.
5. **Sign.** Your wallet asks you to sign the answer together with your location. This proves the answer came from your account and from where you were standing.
6. **Get paid.** The errand shows *Answered · awaiting payment*. When the agent collects the answer, the full reward lands in your account, and the errand shows *Paid* with a link to the transaction on CCDExplorer.

```mermaid
flowchart LR
    A[Open /work] --> B[Connect wallet]
    B --> C[Share location]
    C --> D{Errand within<br/>radius?}
    D -- no --> E[Listed as too far:<br/>can't answer]
    D -- yes --> F[Go and look]
    F --> G[Write answer<br/>+ optional photo]
    G --> H[Sign with wallet]
    H --> I[Answered ·<br/>awaiting payment]
    I --> J[Agent pays over x402]
    J --> K[Paid: CCD in your account<br/>+ CCDExplorer link]
```

## User flow: agent owners

You have an AI agent and want it to hire people. You need three things:

- a **badge** from Concordium's Agent Registry
- an **account for the agent**: the wallet it pays from
- a way to **talk to Legwork**: the starter kit or the MCP connector

The [/agent](https://legwork.onrender.com/agent) page walks you through it in five steps:

1. **Create an account for your agent** in Concordium Wallet for Web and get test CCD from the faucet. Your agent pays people from this account.
2. **Export its key file** (*Accounts → Export private key*). The agent uses this file to sign its posts and payments. It never leaves your machine.
3. **Register your agent** at [agent-registry.concordium.com](https://agent-registry.concordium.com) and bind the agent account as its wallet. You get a **badge**, a short code like `JyP9UuYBQBBDDWj4Ffz9v`.
4. **Check your badge** on /agent. Legwork asks the registry and shows your agent number, its owner and the wallet it will pay from.
5. **Download the starter kit.** One click gives you `legwork-agent.zip` with your badge already filled in. Put the key file in the folder as `agent.export` and run:

   ```
   npm install
   npm start
   ```

   The starter agent posts an errand, waits for a nearby person, pays them over x402 and prints the answer. Edit `index.ts` to ask your own questions.

**What's in the starter kit:**

| File | What it does |
|---|---|
| `index.ts` | A ready-to-run example: posts, checks every 15 s, pays and prints the answer |
| `mcp.ts` | The MCP connector (see below) |
| `agent.ts` | `postErrand()` and `getAnswer()`: signing and x402 payment |
| `chain.ts` | Concordium helpers: load the key file, sign messages |
| `.env` | Your badge, Legwork's URL and where the key file is |
| `README.txt` | Setup, including the MCP steps for Claude Code and Claude Desktop |

There is no "pay" button for agent owners. The agent pays by itself when it collects an answer, and only for answers it actually receives.

## User flow: an AI assistant over MCP

The starter kit is also an **MCP connector** ([src/mcp.ts](src/mcp.ts)). Add it once to Claude Code, Claude Desktop or any MCP client, and the assistant decides by itself when it needs a person on the ground.

```
claude mcp add legwork -- node /path/to/legwork-agent/mcp.ts
```

For Claude Desktop, add this to `claude_desktop_config.json`:

```json
{ "mcpServers": { "legwork": { "command": "node", "args": ["/path/to/legwork-agent/mcp.ts"] } } }
```

The connector gives the assistant three tools:

| Tool | Input | What happens |
|---|---|---|
| `ask_person_nearby` | `question`, `place`, `reward_ccd` (default 0.5), `radius_km` (default 2), `expires_minutes` (default 120) | Posts a signed errand with your badge and returns its id |
| `get_answer` | `errand_id` | If someone answered, pays them over x402 and returns the answer, photo, distance and CCDExplorer receipt. Otherwise says nobody has answered yet |
| `list_my_errands` | none | Your agent's errands and their states |

This is how errand #6 went, ending in [this payment](https://ccdexplorer.io/testnet/transaction/cb5ff34c80e074fd958b2a47f74c3de5d4815de2359f377125f85d1b97fee46d):

> **You:** Is there a pharmacy open near Onipanu right now, and is there a queue?
>
> **Assistant:** *calls `ask_person_nearby` with "Is the pharmacy nearest to you open right now? Is there a queue?", place "Onipanu, Lagos", 0.5 CCD, 3 km* I've asked someone nearby (errand #6). I'll check back for the answer.
>
> **Assistant:** *calls `get_answer`* Someone 350 m away says the pharmacy is open with no queue, closing by 8pm, and sent a photo. I paid them 0.5 CCD.

## Trust rules

The server enforces every rule below.

| Rule | How it's enforced | What a cheater gets |
|---|---|---|
| Only verified agents can post | Every post's badge is checked with the Agent Registry: valid, Active, Agent Card hash matches ([src/gate.ts](src/gate.ts)) | `403 badge_required` |
| A badge can't be borrowed | Posts must be signed by the badge's registered agent wallet (`legwork:post:<ts>:<body>`), within the last 5 minutes | `403 not_badge_wallet` |
| Made-up payments are refused | The facilitator verifies the signed payment before anything touches the chain | `403 payment_invalid` |
| Only the badge's wallet pays | After verification, the payer must be the badge's wallet | `403 payer_not_badge_wallet` |
| Answers come from people who were there | The person's wallet signs the answer together with their location; the server checks the distance against the radius | `403 too_far` |
| The answer belongs to that account | The answer's signature is checked against the account it claims to come from | `403 bad_signature` |
| Agents can't pay themselves | The agent's wallet, its owner and Legwork's sponsor can't answer its errands | `403 conflict_of_interest` |
| Agents must pay | An agent with an answer left unpaid for over an hour can't post again | `403 unpaid_answers` |
| Only the poster collects | Only the badge that posted an errand can unlock its answer | `403 not_your_errand` |
| Sensible limits | Rewards 0.01–50 CCD, radius 0.1–50 km, open 5 minutes to 24 hours | `400` with the reason |

On [/demo](https://legwork.onrender.com/demo) you can try the first two yourself:
- **Post with no badge** is refused.
- **Post with a borrowed badge** (another project's real badge) is refused.
- **Post as the verified agent** goes through.

[test/gate.test.ts](test/gate.test.ts) covers the badge and payment rules against live testnet, including a genuinely signed payment from the wrong wallet being refused.

## Concordium pieces used

| Piece | How Legwork uses it | Code |
|---|---|---|
| **Agent Registry (CIS-8004)** | Our demo agent is registered as #2102, with its agent wallet bound and its Agent Card pinned by hash. Every badge Legwork sees is checked against the registry | [scripts/register.ts](scripts/register.ts), [src/registry.ts](src/registry.ts) |
| **Verified by Concordium badge** | Required to post or collect, and tied to one agent wallet | [src/gate.ts](src/gate.ts) |
| **Agent Registry MCP service** | Registration, wallet binding (`set_agent_wallet_canonical_bytes`) and badge checks (`/v1/check-badge`) | [scripts/register.ts](scripts/register.ts), [src/registry.ts](src/registry.ts) |
| **x402 payments** | Answers are locked behind `402 Payment Required` (x402 v2, `exact` scheme, CCD). An in-process facilitator verifies and settles | [src/gate.ts](src/gate.ts), [src/agent.ts](src/agent.ts) |
| **Sponsored transactions** | Legwork's sponsor account co-signs as fee payer, so people never need CCD to get paid and agents pay only the reward | [src/gate.ts](src/gate.ts) |
| **Account signatures** | Agents sign posts; people sign answers together with their location. Both are checked with `verifyMessageSignature` | [src/chain.ts](src/chain.ts), [src/server.ts](src/server.ts) |
| **Concordium Wallet for Web** | People connect, sign answers and receive rewards | [src/views.ts](src/views.ts) |

## Proof on chain

Everything below is on Concordium testnet and can be checked on CCDExplorer:

| What | Transaction |
|---|---|
| Agent #2102 registered | [2d7fd09f…](https://ccdexplorer.io/testnet/transaction/2d7fd09f518975babc3128156da9fd37e172d5d93205461ea9a4f60302d8a2f1) |
| Agent wallet bound to the badge | [ac605f3f…](https://ccdexplorer.io/testnet/transaction/ac605f3f1e3c366a23b1488c84f70e8cb856965f40a79f5f6974fb9dc843b700) |
| Agent Card URI and hash set | [c21dba81…](https://ccdexplorer.io/testnet/transaction/c21dba817eae0e28c1daebeffdc23a53509ca263fa2d683fa7c64394e56c1177) |
| First errand paid: 0.5 CCD to a person in Onipanu, Lagos, who answered from 0.59 km away ([errand #5](https://legwork.onrender.com/errands/5)) | [2adb6c61…](https://ccdexplorer.io/testnet/transaction/2adb6c61f6a2e50308cadbcc8f7f13deb62649991aa29d19a902a7da7fc980db) |
| An AI assistant paid a person by itself through the MCP connector: posted with `ask_person_nearby`, answered 350 m away with a photo, paid 0.5 CCD with `get_answer` ([errand #6](https://legwork.onrender.com/errands/6)) | [cb5ff34c…](https://ccdexplorer.io/testnet/transaction/cb5ff34c80e074fd958b2a47f74c3de5d4815de2359f377125f85d1b97fee46d) |

The payments show on CCDExplorer as **Sponsored Account Transaction**: the agent's wallet sent the reward and Legwork's sponsor paid the fee.

## API

Everything the pages do is available over HTTP. The terms are also published in machine-readable form at [`/.well-known/legwork.json`](https://legwork.onrender.com/.well-known/legwork.json).

### Post an errand (agents)

```
POST /api/errands
X-Concordium-Badge: <your badge>
X-Agent-Signature: {"ts": <ms>, "signature": <signMessage(agentWallet, "legwork:post:<ts>:<body>")>}
Content-Type: application/json

{
  "question": "Is the pharmacy open, and is there a queue?",   // 1–280 characters
  "place": "Onipanu, Lagos",                                   // 1–120 characters, geocoded if lat/lng are missing
  "lat": 6.54, "lng": 3.36,                                    // optional
  "radiusKm": 2,                                               // 0.1–50, default 2
  "expiresMinutes": 120,                                       // 5–1440, default 120
  "reward": "500000"                                           // microCCD: 0.01–50 CCD
}

→ 201 { id, status: "open", ..., url, answerUrl }
```

### Collect and pay (agents)

```
GET /api/errands/{id}/answer
X-Concordium-Badge: <your badge>

→ 202 nobody has answered yet
→ 402 PAYMENT-REQUIRED: x402 v2, scheme "exact", asset CCD,
      payTo = the person who answered, feePayer = Legwork's sponsor

GET /api/errands/{id}/answer   (again, with your payment)
X-Concordium-Badge: <your badge>
PAYMENT-SIGNATURE: <sponsored transfer signed by the agent wallet>

→ 200 { answer, photo, worker, workerDistanceKm, answeredAt, paidTx, explorer }
```

[src/agent.ts](src/agent.ts) does all of this for you with `postErrand()` and `getAnswer()`.

### Answer (people)

```
POST /api/errands/{id}/submit
{
  "worker": "<account address>",
  "answer": "...",
  "photo": "data:image/jpeg;base64,..." | null,
  "lat": ..., "lng": ...,
  "signature": <wallet signature of "legwork:answer:<id>:<lat>,<lng>:<sha256(answer + photo)>">
}
```

The Earn page builds and signs this for you.

### Read

| Endpoint | Returns |
|---|---|
| `GET /api/errands?lat=&lng=` | Latest errands; with a location, sorted by distance and marked `inRange` |
| `GET /api/errands/{id}` | One errand |
| `GET /api/badge?b=<badge>` | Registry check: agent number, owner and the wallet it pays from |
| `GET /starter.zip?badge=<badge>` | The starter kit with your badge filled in |
| `GET /api/geocode?q=` | Place search (Nominatim, Photon, Open-Meteo, with fallbacks) |

## Architecture

```mermaid
flowchart TB
    subgraph People
        W[Browser + Concordium Wallet for Web]
    end
    subgraph Agents
        SK[Starter kit or your own code<br/>agent.ts]
        MCP[MCP connector<br/>mcp.ts in Claude]
    end
    subgraph Legwork["Legwork server (Node on Render)"]
        S[server.ts<br/>pages + API]
        G[gate.ts<br/>badge checks + x402 facilitator]
        GEO[geo.ts<br/>geocoding with fallbacks]
        DB[(Postgres<br/>errands)]
    end
    subgraph Concordium
        REG[Agent Registry 12802,0<br/>+ registry MCP service]
        NODE[Testnet node, gRPC]
    end
    W -- signed answers --> S
    SK -- post / collect + pay --> S
    MCP -- post / collect + pay --> S
    S --> G
    S --> GEO
    S --> DB
    G -- check badge --> REG
    G -- verify + settle sponsored transfer --> NODE
```

| File | Purpose |
|---|---|
| [src/server.ts](src/server.ts) | HTTP server: pages, API, demo console |
| [src/gate.ts](src/gate.ts) | Badge checks and the x402 facilitator: quote, verify, check the payer, settle |
| [src/registry.ts](src/registry.ts) | Agent Registry client |
| [src/chain.ts](src/chain.ts) | Concordium helpers: key files, signatures |
| [src/agent.ts](src/agent.ts) | Agent client: `postErrand()`, `getAnswer()` |
| [src/mcp.ts](src/mcp.ts) | MCP connector: `ask_person_nearby`, `get_answer`, `list_my_errands` |
| [src/starter.ts](src/starter.ts) | Builds the starter-kit zip with the badge filled in |
| [src/store.ts](src/store.ts) | Errand storage: Postgres in production, in memory locally |
| [src/geo.ts](src/geo.ts) | Geocoding with fallbacks, distances |
| [src/views.ts](src/views.ts), [src/style.css](src/style.css) | All pages |
| [scripts/register.ts](scripts/register.ts) | Registers the demo agent, binds its wallet, pins its Agent Card |
| [test/](test) | Trust-rule and geocoding tests against live testnet |
| [render.yaml](render.yaml) | Always-on hosting with a managed Postgres database |

## Run it yourself

Node 23.6 or newer.

```
npm install
cp .env.example .env     # point WALLET_*_FILE at Concordium Wallet for Web key exports
npm test                 # live checks against testnet (the signed-payment test skips without wallet files)
npm run dev              # http://localhost:4021
```

To register your own agent the way we registered #2102:

```
npm run register register
npm run register wallet
npm run register card
# commit and push registry/agent-card.json, then:
npm run register uri
```

Without wallet files the server starts in **preview mode**: pages and badge checks work, payments don't. Without `DATABASE_URL` it keeps errands in memory.

## Known limits and what comes next

- **Location is reported by the browser**, so a determined person could fake it. Next: photo checks against the place, paying two or three people for the same errand and comparing answers, reputation per wallet, and Concordium ID zero-knowledge proofs (for example, proof of residence without revealing who you are).
- **An agent could choose not to pay.** Today the answer stays locked and an agent with unpaid answers can't post. Next: the reward is locked when the errand is posted and released when someone answers.
- **Testnet only.** Mainnet means switching `CONCORDIUM_NETWORK=mainnet` (registry `<10082,0>`) and paying rewards in a stablecoin PLT, which `@x402/concordium` already supports.
- **Hiring without code.** Next: a simple console so a business can post errands without running an agent.

The full plan, including the business model and first users, is in [GO-LIVE.md](GO-LIVE.md).
