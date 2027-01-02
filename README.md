# CryptoKaiju website

The site at [cryptokaiju.io](https://cryptokaiju.io): collection pages, token lookup, minting and shipping claims for physical collectibles.

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4. Hosted on Vercel.

## Run it locally

Requires Node 22 (see `.nvmrc`).

```bash
npm ci
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000.

The only variable the app cannot start without is `NEXT_PUBLIC_THIRDWEB_CLIENT_ID`. `.env.example` lists every variable, what it is for and what happens when it is missing.

The blog and Kaijudex need the Contentful settings; without them those pages show an error and `npm run build` fails. To work on other parts of the site without Contentful access, set `ALLOW_EMPTY_CONTENT=true` in `.env.local`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no output |
| `npm test` | Unit tests (Vitest) |
| `npm run check` | Lint, type-check and tests together |

CI (`.github/workflows/ci.yml`) runs lint, type-check, tests and a build on every pull request and on `main`.

## What the site depends on

| Service | Used for | Where |
| --- | --- | --- |
| Ethereum mainnet | Token data, mint price, minting, shipping payments | `src/lib/thirdweb.ts`, `src/lib/services/BlockchainCryptoKaijuService.ts` |
| thirdweb | Wallet connection and transactions | `src/lib/thirdweb.ts` |
| Mint claim backend | Reserves a mintable token and its proof before minting | `src/components/home/HeroSection.tsx` (separate repository) |
| Contentful | Blog posts and Kaijudex batches | `src/lib/contentful.ts` |
| Airtable | Shipping orders | `src/lib/server/airtableOrders.ts` |
| IPFS (Pinata gateway) | Token metadata and images | `src/app/api/ipfs/` |
| OpenSea API | Fallback metadata and wallet holdings | `src/app/api/opensea/` |
| CoinGecko | ETH price for shipping quotes | `src/app/success/page.tsx`, `src/lib/server/paymentVerification.ts` |

Contracts (Ethereum mainnet): Kaiju NFT `0x102C527714AB7e652630cAc7a30Abb482B041Fd0`, mint contract `0x86153A0d9c060BE48A0cfc2daEed3Eee957C9DD7`.

## Layout

```
src/app/            Pages and API routes (App Router)
src/app/api/        orders, ipfs and opensea route handlers
src/components/     UI, grouped by page area
src/lib/            Data access, hooks and helpers
src/lib/server/     Server-only code used by the API routes
src/test/           Test helpers
```

## Shipping orders

After minting, the owner pays shipping in ETH on `/success` and the order is saved by `POST /api/orders`.

- The server checks the payment on-chain before saving: it must be confirmed, sent to the shipping wallet (`src/lib/shipping.ts`) and sent from the ordering wallet.
- Saving is idempotent per payment transaction, so the page can retry safely.
- Airtable requests are kept few, because the free plan allows 1,000 a month: one when the buyer presses Pay, then one read and one write when the order is saved. Nothing is sent to Airtable while a payment is still confirming.
- A paid order is never dropped. If the amount, token ownership or an earlier order cannot be confirmed, the order is saved with status `Needs Review` and a note explaining why.

Airtable columns used: `Order Number`, `Status`, `Customer Name`, `Email`, `Phone`, `Shipping Address`, `Special Instructions`, `NFTs`, `NFT Count`, `Shipping Cost`, `Currency`, `Created At`, `NFC IDs`, `Token URIs`, and for payment details `Transaction Hash`, `Wallet Address`, `Amount Paid ETH`, `ETH Price USD`, `Review Notes`. If the payment columns are missing, the payment reference is written into `Special Instructions` instead.

Shipping rates live in `src/lib/shipping.ts` and are shared by the page and the API.

## Setting up a batch

`/admin/batch/` sets up a new release without the command line. Only wallets listed in `ADMIN_WALLETS` can sign in; they do it by signing a message, and the list is checked again on every request.

1. **Kind of release.** Open (first come, first served, minted from the home page) or gated (each Kaiju reserved for the wallet in a `recipient` column). The contract keeps one list of each.
2. **Spreadsheet.** One row per Kaiju, as CSV. Every problem is listed by row and column before anything is published.
3. **Images.** The image column holds an IPFS address, or the name of a file uploaded on the page.
4. **Publish.** Pins each Kaiju's metadata and then the list (`src/lib/batch/`). The list is the same format the original generator scripts wrote, and the tests compare the two.
5. **Mint contract.** Pause, set the list, set the price, unpause. Each is a transaction the contract owner approves in their own wallet; the site holds no key that can change the contract.
6. **Claim service.** For an open release, asks the claim service to load the new list (needs `CLAIM_ADMIN_TOKEN`).

The settings it needs are in `.env.example`.

## When a service fails

- **Content (Contentful):** a failed read is an error, never "no content". Pages that are already published keep their last good copy, and a build stops instead of publishing an empty blog or Kaijudex.
- **Health check:** `GET /api/health` reads each service once (orders table, content, marketplace, Ethereum, mint service) and answers 200 when all are fine, or 503 naming the ones that are not. The answer is reused for a minute. The orders table is the exception: Airtable counts every request against a monthly allowance, so a healthy table is read once in six hours and a failing one once in a quarter of an hour, shared by every server instance. Point an uptime monitor at it and at the home page.

## Deployment

Vercel builds and deploys `main`; pull requests get preview deployments. Environment variables are set in the Vercel project. Redirects for old URLs are in `vercel.json`. A build fails if the Contentful settings are missing or Contentful cannot be read.
