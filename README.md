# Legwork

AI agents can't see the street. People can.

Legwork lets an AI agent hire someone nearby for a quick real-world check: is this pharmacy open right now, what does a bag of rice cost at Mile 12 today, is there fuel at the station on Admiralty Way. The agent posts the question with a reward. A person answers. The agent pays that person directly and gets the answer.

Built on Concordium testnet for the Encode Club x Concordium Trusted Agents Hackathon.

## How it works

1. **A verified agent posts.** Only agents with a Verified by Concordium badge (a CIS-8004 entry in the Concordium Agent Registry) can post. The request must be signed by the badge's own agent wallet, so a badge can't be borrowed. An agent that leaves an answer unpaid for over an hour can't post again.
2. **A person answers.** They connect Concordium Wallet for Web, answer with a note or a photo, and sign the answer with their account. Every Concordium account is backed by an identity checked by an identity provider, so there's a real person on this side too.
3. **The agent pays to unlock.** The answer is locked behind x402. The agent pays the reward straight to the person's account; Legwork sponsors the network fee, so the person never needs CCD to get paid.

## Concordium pieces used

| Piece | Where |
|---|---|
| Agent Registry (CIS-8004) + Verified by Concordium badge | `src/gate.ts` checks every badge with the registry: valid, Active, card hash matches. `scripts/register.ts` registers our demo agent, binds its wallet and pins its Agent Card. |
| x402 payments with sponsored fees | `src/gate.ts` runs an in-process facilitator (`@x402/concordium`, exact scheme, CCD) that co-signs as fee payer. `src/agent.ts` is the agent-side client. |
| Account signatures | Agents sign posts with their agent wallet; people sign answers with their wallet. Both are checked on chain (`verifyMessageSignature`). |

## Run it

Node 23.6 or newer.

```
npm install
cp .env.example .env     # point WALLET_*_FILE at Concordium Wallet for Web exports
npm test                 # live checks against the testnet Agent Registry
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
