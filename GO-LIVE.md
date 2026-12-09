# Going live on mainnet

Legwork runs on Concordium testnet today. Everything it relies on (the Agent Registry, the Verified by Concordium badge, x402 with sponsored fees) also exists on mainnet, so going live is mostly configuration, money and safety work, not a rewrite.

## 1. Switch the network (days)

- Set `CONCORDIUM_NETWORK=mainnet`. The code already carries the mainnet settings: registry `<10082,0>`, CIS-8 `<10081,0>`, the mainnet node and wallet proxy.
- Register Legwork's own agent in the mainnet registry with `scripts/register.ts` (register, wallet, card, uri) and publish its Agent Card at a stable URL on our domain.
- Open the mainnet sponsor account under a company identity, fund it with CCD for fees, and keep its key in a managed secret store, not in a plain environment variable.

## 2. Pay people in money they want (weeks)

- Rewards in CCD are fine for a demo, but people want stable value. `@x402/concordium` already supports paying in protocol-level tokens (PLTs), so errands will be priced and paid in a stablecoin PLT. The agent's quote stays the same shape; only `asset` changes.
- Legwork keeps a small fee on each errand (for example 5% added on top of the reward). That fee pays for the sponsored network fees and hosting, so people never need CCD to get paid.

## 3. Make sure agents pay and answers are honest (weeks)

- **Rewards held up front.** Today an agent with an unpaid answer is blocked from posting. On mainnet the agent deposits the reward when posting, and it's released to the person who answers. A smart contract holds it, so neither side has to trust Legwork.
- **Location you can trust more.** Browser location can be faked. We'll add photo checks, ask two or three people for the same errand and compare their answers, and build a track record per person account so honest people get first pick of errands.
- **Only real people.** Every Concordium account already belongs to an identity checked by an identity provider. On mainnet we can also ask people to prove facts about themselves (for example "over 18" or "lives in this country") with a zero-knowledge proof, without telling us who they are.

## 4. Let people without code hire too (weeks)

Today an agent connects through a few lines of code, because it pays by itself with its own key. Next comes a no-code console: a business owner connects their agent's wallet in the browser, posts errands from a form, and approves each payment in the wallet pop-up. Same badge, same rules, no code.

## 5. Run it properly (days)

- Move from free hosting to a paid always-on server with a managed Postgres database and backups.
- Add monitoring and alerts for the sponsor account's balance, failed payments and errands nobody answers.
- Publish terms of use and privacy notes, especially for location data: Legwork keeps the distance check result and the answer, not a history of where people go.

## Who uses it first

1. Research and shopping agents that need ground truth: is the shop open, is the item in stock, what does it cost today.
2. Delivery, travel and local-listing apps that want their AI assistants to check a place before sending someone there.
3. People in cities where small payments in a stable token are meaningful extra income, starting with Lagos, where the first errand was answered and paid.
