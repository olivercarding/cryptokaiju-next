# CryptoKaiju — Project Revival Audit

> **Audit date:** 7 June 2026
> **Auditor:** Automated full-repository review (read-only; no application code changed)
> **Repository:** `github.com/olivercarding/cryptokaiju-next` (branch `main`)
> **Scope:** Discovery, architecture explanation, technical + design audit, and a phased revival plan. No upgrades, deletions, or refactors were performed.

---

## 1. Executive summary

**What it is.** CryptoKaiju is a Next.js 14 (App Router) website for "connected collectibles" — physical toys with an embedded NFC chip linked to an Ethereum NFT. The site markets and mints a **mystery-box** drop, lets owners look up / view their Kaiju on-chain, browses a character database ("Kaijudex"), serves a Contentful-powered blog, and collects shipping details after a mint. It is the modern rebuild of an older WordPress/WooCommerce store (the large redirect map in `vercel.json` is migrated WooCommerce URLs) and is deployed on Vercel.

**How healthy is it?** **Structurally healthy, operationally rough.** The fundamentals are sound and — importantly — **it installs cleanly, type-checks with zero errors under `strict`, and produces a successful production build**. The problems are not architectural rot; they are accumulated cruft, a few real bugs, missing production hygiene, and one security item that needs immediate attention. This is a **good candidate for revival** rather than a rewrite.

**Top risks (act first):**
1. 🔴 **An OpenSea API key is committed in git history** (`a221b5fb89fb4ffeb5fbf4fa42cc6532`). The current code reads it from an env var, but the key is permanent in history on a public-style repo and should be **rotated immediately**.
2. 🔴 **~1.6 MB of First Load JS on every page** — the Web3 stack is forced into the global bundle by the root-layout provider, so even `/privacy` and `/terms` ship the full wallet stack.
3. 🔴 **Systemic broken links** — a repeated `/kaijudx/...` typo (missing the "e", 9 occurrences) means homepage character/CTA links 404.
4. 🟠 **Linting is non-functional** (no ESLint config; the packages aren't installed) and **there are no tests**.
5. 🟠 **Unauthenticated, PII-handling API routes** plus a production debug endpoint that leaks environment hints.

**Verdict:** Suitable to revive. Phase 1 (stabilise) is small and high-value; the redesign can then proceed on a solid, type-safe foundation with a coherent existing brand token system.

---

## 2. Current project overview

### Framework & tooling
| Area | Choice | Notes |
|---|---|---|
| Framework | **Next.js `14.2.15`**, **App Router** | Pure App Router (`src/app`), no Pages Router. One major version behind Next 15. |
| UI | **React `18.3.1`** | React 19 not yet adopted. |
| Language | **TypeScript `5.7.2`**, `strict: true` | Path alias `@/* → src/*`. Type check passes clean. |
| Styling | **Tailwind CSS `v4.1.7`** (CSS-first `@theme`, OKLCH, `@tailwindcss/postcss`) | Modern, current. Plus stray `styled-jsx` and an unused `styled-components` dep. |
| Web3 | **thirdweb `v5`**, **ethers `v6`** | Wallet connect, contract reads/writes, minting. |
| CMS | **Contentful `v10`** | Blog + Kaiju batches. `next-sanity`/`@sanity/*` present but **unused** (migration leftover). |
| Animation | **framer-motion `v11`** | Used in 31 files. |
| Icons | **lucide-react** | Used in 25 files. |
| Data store | **Airtable** (REST) | Orders + shipping records. |
| Analytics | `@vercel/analytics`, `@vercel/speed-insights`, **Google Tag Manager** (`GTM-PF4KKMF`, hardcoded) | |
| Package manager | **npm** (`package-lock.json`) | Scripts: `dev`, `build`, `start`, `lint` only. No `typecheck`/`test`. |
| Hosting | **Vercel** (`vercel.json`, framework `nextjs`) | Two API routes pinned to `maxDuration: 30`. |

### Major folders (`src/`)
- **`app/`** — App Router routes, layouts, API routes, `sitemap.ts`, metadata/icon files.
- **`components/`** — `home/`, `layout/` (Header, Footer), `pages/` (large `*PageClient` components), `blog/`, `shared/`, `analytics/`.
- **`lib/`** — `services/` (Contentful, on-chain, shipping), `hooks/`, `utils/`, `data/`, plus `contentful.ts`, `thirdweb.ts`, `seo.ts`, `structured-data.ts`, `api.ts`.
- **`config/`** — `batches.ts` (local fallback batch data, 696 lines).
- **`public/`** — `images/` (character art, product shots, a few audio clips), `videos/` (how-it-works clips), and leftover default `create-next-app` SVGs.

### Routes
- **Static/ISR pages:** `/`, `/about`, `/blog`, `/faq`, `/kaijudex` (ISR 300s), `/my-kaiju`, `/nft`, `/privacy`, `/terms`, `/success`.
- **Dynamic (SSR on demand):** `/blog/[slug]`, `/kaiju/[tokenId]`.
- **SSG + ISR with params:** `/kaijudex/[slug]` (`generateStaticParams`, ISR 300s).
- **Feeds/meta:** `/blog/rss`, `/sitemap.xml`, `/manifest.json`.
- **API:** `/api/ipfs/[...path]`, `/api/opensea/[...path]`, `/api/orders`, `/api/webhook`, `/api/debug-contentful`.

### Integrations
Contentful (CMS) · thirdweb + Ethereum mainnet contracts (NFT `0x102c…1fd0`, MerkleMinter `0x86153A0d…`) · OpenSea API (via proxy) · IPFS via Pinata gateway (via proxy) · Airtable (orders) · CoinGecko (client-side ETH price) · Google Tag Manager + Vercel Analytics/Speed Insights.

---

## 3. How the project works (plain English)

**User journey.** A visitor lands on the home page and sees a hero with the mystery-box mint, a "how it works" section (autoplaying WebM/MP4 clips), a showcase of physical collectibles, and a CTA. Connecting a wallet (thirdweb) enables minting; after a successful mint the app stores the minted NFT data in `sessionStorage` and routes to **`/success`**, where the buyer enters shipping details and pays a shipping fee **in ETH** (converted from a hardcoded USD rate table using a live CoinGecko price) to a fixed wallet address. The order (including PII) is POSTed to `/api/orders`, which writes it to Airtable. Owners can browse the **Kaijudex** character database, open a character page, look up any token on **`/nft`**, and view their holdings on **`/my-kaiju`**. A Contentful-backed **blog** provides editorial content.

**How pages are generated.** The dominant pattern is a thin **server component** (`page.tsx`) that exports `metadata` (and JSON-LD `<script>`s) and renders a large **`'use client'` `*PageClient`** component for the interactive UI. Marketing pages are statically prerendered; the Kaijudex listing and detail pages use **ISR** (revalidate every 5 minutes) with `generateStaticParams` building known slugs at build time; token and blog-post pages render **dynamically** on demand. There are **no server actions**.

**Where content comes from.** Three sources: **Contentful** (blog posts + Kaiju "batches", fetched server-side through `KaijuBatchService`/`contentful.ts`), **the blockchain** (token ownership, supply, mint price, traits via `BlockchainCryptoKaijuService` + thirdweb/ethers, with OpenSea/IPFS as metadata/image sources through the proxy routes), and **hardcoded local data** (`src/config/batches.ts` and inline arrays in home components — e.g. "boxes left: 427").

**How state is handled.** No global state library. State is local React (`useState`/`useEffect`) plus thirdweb React hooks (`useActiveAccount`, `useSendTransaction`) and custom hooks (`useBlockchainCryptoKaiju`, `useMintPrice`, `useTotalSupply`). Cross-step data (minted NFTs → shipping) is passed via `sessionStorage`. The `ThirdwebProvider` in the root layout supplies wallet context app-wide.

**How styling works.** Tailwind v4 with a CSS-first config in `globals.css`: an `@theme` block defines brand tokens (`--color-kaiju-pink`, `--color-kaiju-navy`, character background colours, radii, spacing, prose variables) in OKLCH, plus `@layer` utilities/components (`.btn-primary`, gradients, a pixel border, rich-text prose). Components consume these via Tailwind classes (`bg-kaiju-pink`, etc.). Two secondary mechanisms exist: a `<style jsx global>` block in the Header and the unused `styled-components` dependency.

**How deployment likely works.** Vercel builds with `npm run build` and serves the App Router output; static pages are CDN-cached, ISR pages revalidate on a timer, dynamic routes and `/api/*` run as Vercel Functions (two pinned to 30s). Environment variables (Contentful, thirdweb client ID, Airtable, OpenSea, wallet/site config) are supplied in the Vercel dashboard. The extensive `vercel.json` redirects preserve SEO from the old WooCommerce URLs.

**Under-documented / unclear areas.** The README is still the default `create-next-app` text; there is **no `.env.example`** despite ~17 env vars; `src/config/batches.ts` vs Contentful as the source of truth is ambiguous; several `/api/og/*` dynamic OG-image routes are referenced but **not implemented**; and it is unclear whether the mint + ETH-shipping flow is currently live in production.

---

## 4. Current status

| Area | Status | Evidence | Notes |
|---|---|---|---|
| **Install** | ✅ Pass | `npm install` → 1490 packages in ~24s, no errors | Clean against committed lockfile. |
| **Dev server** | ✅ Likely OK | Build + type-check pass; `next dev` script present | Not long-run in this audit; needs `NEXT_PUBLIC_THIRDWEB_CLIENT_ID` or it throws at import. |
| **Build** | ✅ Pass | `next build` → "Compiled successfully", 21/21 pages | Run with a dummy client ID; Contentful errors during build are only because creds were absent in the test (caught gracefully). |
| **Type checking** | ✅ Pass | `tsc --noEmit` → 0 errors under `strict` | Strong positive; one `@ts-expect-error` in `layout.tsx`. |
| **Lint** | ❌ Broken | `npm run lint` drops into interactive ESLint setup, exits 1 | No `.eslintrc`; `eslint`/`eslint-config-next` not installed. `next build` simply skips linting. |
| **Tests** | ❌ None | No test script, framework, or test files | No coverage of mint flow, services, or utilities. |
| **Dependencies** | ⚠️ At risk | `npm audit` → 70 vulns (2 critical, 24 high, 41 moderate, 3 low) | Mostly transitive via thirdweb (`@reown/appkit`, `@walletconnect`) and `yaml` (via dead `@sanity`). ~11 unused deps. |
| **Routing** | ✅ Good (minor) | App Router tree; `vercel.json` + `next.config.js` redirects | Redirects duplicated across both files; Header navigates with `<button>`+`router.push` instead of `<Link>`. |
| **Styling** | ✅ Good (mixed) | `globals.css` `@theme` tokens; Tailwind v4 | Coherent token system. Two stray styling mechanisms; `styled-jsx` targets non-existent RainbowKit selectors. |
| **Content** | ⚠️ Mixed | Contentful + hardcoded arrays | Live-looking stats are hardcoded; placeholder/mismatched copy; CMS vs `config/batches.ts` source-of-truth unclear. |
| **Accessibility** | ⚠️ Baseline | 40 `alt=` / 44 images; 3 `aria-*`; 3 `role="dialog"` | Decent alt coverage; nav-as-buttons, no skip link, modals need focus-trap/ESC verification. Not formally audited. |
| **Performance** | 🔴 Poor | First Load JS ~**1.6 MB**, vendor chunk **1.54 MB** | Web3 stack global via root-layout provider; 137 `console.log`; heavy framer-motion. |
| **SEO** | ⚠️ Mixed | Metadata/JSON-LD/sitemap present | Google verification is a placeholder; OG images + `/api/og/*` missing; no `robots.txt`; broken internal links. |
| **Security** | 🔴 Needs work | Key in git history; open/unauth API routes; debug endpoint | See §6 and the Security table below. |
| **Deployment readiness** | ⚠️ Conditional | Builds and is Vercel-configured | Ready to deploy mechanically, but secret rotation + env documentation needed before a clean relaunch. |

---

## 5. What is right (keep / build on)

- **It builds and type-checks cleanly.** Zero TS errors under `strict` is a meaningful asset — the redesign starts from a type-safe base.
- **Clear App-Router architecture.** The "server shell emits metadata + JSON-LD, client component handles UI" pattern is consistent and sensible.
- **A real brand token system already exists.** `globals.css` `@theme` defines colours (OKLCH), spacing, radii, typography, and prose variables — a usable design-token foundation for a redesign.
- **Good SEO scaffolding.** Centralised `seo.ts`, structured data (`Organization`, `Website`, `Collection`, `HowTo`, `Product`), `metadataBase`, canonicals, and a generated `sitemap.ts`.
- **Thoughtful migration handling.** The big `vercel.json` redirect map preserves legacy WooCommerce URLs — good for retained search equity.
- **Sensible image config.** `next/image` with scoped `remotePatterns` (Contentful, OpenSea, IPFS gateways), WebP, device sizes, and long cache headers.
- **Reusable, well-built components.** `Footer` (proper `<Link>`/`rel="noopener"`), `Header` (polished, just needs link semantics), `PolaroidCard`, `MysteryCard`, `MysteryBox`, `KaijuImage`, `ErrorDisplay`, `MintSuccessModal`, `SharedConnectButton`.
- **Defensive data fetching.** Service calls and `generateStaticParams`/`generateMetadata` wrap Contentful in try/catch, so missing data degrades gracefully instead of failing the build. A dedicated `lib/utils/errorHandling.ts` exists.
- **Resilient IPFS/OpenSea proxies.** Primary-gateway-with-fallback logic and BigInt-safe serialization show real production hardening.

---

## 6. What is wrong (issues, risks, cruft)

### Bugs / correctness
- 🔴 **`/kaijudx/...` typo (9 occurrences, 4 files):** `components/home/MysteriesSection.tsx`, `components/pages/HomePageClient.tsx`, `lib/seo.ts`, and the **`getBatchUrl()` helper in `lib/utils/batchUtils.ts:188`**. The real route is `/kaijudex/[slug]`, so homepage character cards, mystery-box CTAs, and any link built via `getBatchUrl()` **404**.
- 🟠 **Hardcoded "live" stats:** `boxesLeft: 427` / `count: 427` / `ultraRareChance: '5%'` in `HomePageClient.tsx` are static but presented as real-time inventory.
- 🟠 **Placeholder/mismatched copy:** e.g. the "Meme" collectible's `essence` ("Cute, soft and cuddly") and `description` ("Ancient water spirit…") don't match.
- 🟡 **`<head>` rendered inside a page body** (`kaijudex/[slug]/page.tsx`) — a Pages-Router idiom; these `product:*` meta tags land in `<body>` and are largely ineffective in App Router.
- 🟡 **Inconsistent shipping wallet:** `success/page.tsx` hardcodes `PAYMENT_ADDRESS` while `NEXT_PUBLIC_SHIPPING_WALLET` exists elsewhere.

### Security
| # | Severity | Finding | Evidence |
|---|---|---|---|
| 1 | 🔴 Critical | **OpenSea API key in git history** — must be rotated | `OPENSEA_API_KEY = 'a221b5fb89fb4ffeb5fbf4fa42cc6532'` in history; current code uses `process.env` |
| 2 | 🟠 High | **`/api/orders` is unauthenticated** and accepts PII (name, email, phone, address); no rate-limiting/CSRF/spam protection | `app/api/orders/route.ts` |
| 3 | 🟠 High | **Airtable formula injection** — `orderNumber` interpolated raw into `filterByFormula={Order Number}='${orderNumber}'` | `app/api/orders/route.ts` GET |
| 4 | 🟠 Med | **Production debug endpoint** leaks env presence + 8-char token/space-ID previews + stack traces | `app/api/debug-contentful/route.ts` |
| 5 | 🟠 Med | **Unsecured webhook placeholder** — accepts/logs any JSON, no signature verification | `app/api/webhook/route.ts` |
| 6 | 🟡 Low | **Open proxies** (`/api/ipfs`, `/api/opensea`) — host-fixed but no allowlist on the path/abuse controls | route files |
| 7 | 🟡 Low | **Client-trusted shipping amount** — ETH cost computed client-side, no server verification | `success/page.tsx` |
| 8 | 🟡 Low | **70 dependency vulnerabilities** (2 critical) | `npm audit` |

### Performance
- 🔴 **~1.6 MB First Load JS site-wide / 1.54 MB vendor chunk.** `ThirdwebProvider` in the root layout pulls thirdweb + ethers + WalletConnect into every route's shared bundle, including purely static pages.
- 🟠 **137 `console.log` statements** ship to production (servers + browser console).
- 🟠 **framer-motion in 31 files** inflates JS and main-thread work, especially on mobile.
- 🟡 **In-memory `Map` caches** in the IPFS/OpenSea routes don't persist across serverless invocations.

### SEO
- 🔴 **Placeholder Google verification:** `verification: { google: 'your-google-verification-code' }` in `layout.tsx`.
- 🔴 **Missing OG images:** `/images/og-default.jpg` and the `og-*.jpg` set don't exist; the referenced **`/api/og/*` dynamic image routes are not implemented** → broken/blank social previews.
- 🟠 **No `robots.txt` / `app/robots.ts`** — sitemap exists but isn't advertised.
- 🟠 **Partial favicon breakage:** `favicon.ico`, `apple-icon.png`, `manifest.json` resolve via App-Router convention, but `layout.tsx` also hardcodes `/favicon-16x16.png` etc. that **404** (those files live in `src/app/` under non-convention names, and are also redundantly declared in three places).

### Error handling & resilience
- 🟠 **No route-level boundaries anywhere:** no `loading.tsx`, `error.tsx`, `not-found.tsx`, or `global-error.tsx`. Runtime errors fall back to Next's default screens; no custom 404 or loading states.

### Dead code / cruft / config hygiene
- **3 empty (0-byte) files:** `lib/animations.ts`, `components/pages/NFTPageClient.tsx`, `components/pages/MyKaijuPageClient.tsx`.
- **4 overlapping blog rich-text renderers:** `RichTextRenderer`, `ImprovedRichTextRenderer`, `EnhancedRichTextRenderer`, `InlineContentRenderer` — iterative versions never consolidated.
- **~11 unused dependencies:** `styled-components`, `nuka-carousel`, `next-sanity`, `@sanity/icons`, `@sanity/types`, `contentful-management`, `node-fetch`, `dotenv`, `csv-stringify`, `@tailwindcss/line-clamp` (a v3 plugin, redundant/incompatible with Tailwind v4), `react-is`/`@types/react-is` (v19 against React 18).
- **Three styling systems:** Tailwind v4 (primary) + `styled-jsx` (Header block targets dead RainbowKit `[data-rk]` selectors — this app uses thirdweb) + `styled-components` (unused dep).
- **Duplicate `dangerouslyAllowSVG` key** in `next.config.js` images config.
- **Boilerplate metadata:** `package.json` keeps default `create-next-app` `description`/`license: ISC`/`main: next.config.js`; `"type": "commonjs"` while `postcss.config.mjs` uses ESM. **README is the default template.**
- **No `.env.example`** for ~17 environment variables.

---

## 7. Redesign considerations

### Keep
The brand token system (`@theme`), `Footer`, the server-shell/metadata pattern, `seo.ts` + structured data, the redirect map, image config, and the polished shared components (`PolaroidCard`, `MysteryCard`, `MysteryBox`, `MintSuccessModal`).

### Replace / refactor
- **Consolidate the four rich-text renderers into one** Contentful renderer.
- **Refactor Header navigation to `<Link>`** (restores prefetch, middle-click, a11y, crawlability) and drop the dead `styled-jsx`/RainbowKit CSS.
- **Lazy-load the wallet stack.** Move `ThirdwebProvider` out of the global root so static/marketing pages don't ship Web3; load it only on routes that mint/connect (dynamic import / route-group provider). This is the single biggest performance win.
- **Make content data-driven.** Move hardcoded home arrays + "boxes left" into Contentful or on-chain reads; reconcile `config/batches.ts` vs Contentful into one source of truth.

### Suggested design-system direction
- Promote the existing tokens into a documented scale (type ramp, spacing scale, semantic colour roles, elevation, radii). Add a **display/heading typeface** to complement Open Sans — the playful collectibles brand currently leans on a single generic family.
- Build a small primitive layer (`Button`, `Card`, `Section`, `Container`, `Heading`, `Prose`) on the tokens to enforce consistency and cut bespoke class strings.
- Adopt a motion budget (standard durations/easings, `prefers-reduced-motion` support) instead of ad-hoc framer-motion per component.

### Page structure
Standardise every page on: server shell (metadata + JSON-LD) → typed data fetch → presentational components. Add `loading.tsx`/`error.tsx` per segment and a branded `not-found.tsx`.

### Content structure
Define Contentful models for home sections, collectibles/batches, and FAQ so marketing copy and stats are editable without code. Remove placeholder/mismatched copy.

### Mobile & responsive
Header/Footer are responsive already. Reduce mobile motion, verify the connect-button/modal styling against thirdweb's actual markup (current overrides target RainbowKit), and re-check tap targets and the multi-step `/success` form on small screens.

### Accessibility
Add a skip link; ensure modals trap focus and close on ESC; convert nav buttons to links; verify heading order and `kaiju-pink`-on-white / white-on-gradient contrast; complete `alt` coverage.

### Performance
Code-split Web3, strip `console.log` in production, lazy-load below-the-fold animation, and add real CDN/edge caching for the proxy routes instead of in-memory maps.

---

## 8. Recommended revival plan

### Phase 1 — Stabilise
- Create `.env.example` documenting all ~17 variables; confirm a working `.env.local`.
- **Rotate the exposed OpenSea API key.**
- Add a working ESLint setup (`eslint` + `eslint-config-next` + `.eslintrc`) so `npm run lint` runs; add a `typecheck` script (`tsc --noEmit`).
- Fix the `/kaijudx` → `/kaijudex` typo everywhere (incl. `getBatchUrl()`).
- Add `not-found.tsx`, segment `error.tsx`, and `loading.tsx`.
- Confirm `next dev` and the mint/lookup happy paths run locally.

### Phase 2 — Modernise safely
- Remove the ~11 unused dependencies (eliminates a chunk of the audit vulns, incl. the dead `@sanity`/`yaml` chain) and the 3 empty files.
- Run `npm audit fix`; review remaining thirdweb/WalletConnect advisories.
- Strip/guard production `console.log`; remove or auth-gate `/api/debug-contentful`; harden `/api/orders` (auth/rate-limit/validation, fix the formula-injection) and `/api/webhook` (signature verification).
- Real README; clean `package.json` metadata; de-duplicate redirects and the `dangerouslyAllowSVG` key.
- Plan the **Next 15 / React 19** upgrade (note: `params`/`searchParams` become async — `kaijudex/[slug]` and `kaiju/[tokenId]` use them synchronously today).

### Phase 3 — Redesign foundations
- Formalise design tokens; add a heading typeface; build the primitive component layer; define a motion system with reduced-motion support; consolidate rich-text rendering.

### Phase 4 — Redesign pages
- Rebuild on the new primitives in priority order: Home → Kaijudex (list + detail) → Mint/Success → NFT lookup / My Collection → Blog → legal/about. Move copy + stats into the CMS as you go.

### Phase 5 — QA & launch
- Responsive + cross-browser passes (incl. Safari video fallbacks already present); automated a11y (axe/Lighthouse) + manual keyboard/screen-reader; performance budget verification (target First Load < ~300 KB on marketing pages after code-splitting Web3); SEO checks (OG images, `robots.txt`, verification token, canonical/redirect audit); analytics verification; final content review; staged Vercel deploy.

---

## 9. Open questions (need your decision)

1. **Visual direction** — keep the playful kaiju brand and evolve it, or a bigger modernisation? Any reference sites?
2. **Brand assets** — vector logo, a display/heading font licence, and OG-image templates available?
3. **Source of truth** — standardise collectible data on Contentful, on-chain, or keep `config/batches.ts`? Keep Sanity fully removed?
4. **Commerce/orders** — keep Airtable + client-side ETH shipping, or move orders to a proper backend with server-side payment verification?
5. **Live status** — is minting + ETH-shipping currently live on mainnet? Which contracts are canonical?
6. **Audience priority** — existing collectors vs. crypto-curious newcomers (affects wallet-onboarding emphasis)?
7. **Platform & secrets** — confirm Vercel; who holds the env vars; is there a staging environment?
8. **Scope/budget** — full redesign of all pages, or a phased page-by-page rollout?

---

## 10. Appendix — checks run

**Environment:** Node `v25.2.1` / npm `11.6.2`, macOS, `npm` package manager, `gh` CLI authenticated as `olivercarding`. (Note: Node 25 is a bleeding-edge non-LTS line; Vercel's default is Node 24 LTS — pin an `engines`/Node version for parity.)

| Command | Result |
|---|---|
| `npm install --no-audit --no-fund` | ✅ 1490 packages added in ~24s, no errors |
| `npx tsc --noEmit` | ✅ 0 type errors (strict) |
| `NEXT_PUBLIC_THIRDWEB_CLIENT_ID=… npm run build` | ✅ Compiled successfully; 21/21 static pages generated |
| `npm run lint` | ❌ Exit 1 — interactive ESLint setup prompt (no config; packages absent) |
| `npm audit` | ⚠️ 70 vulnerabilities (2 critical, 24 high, 41 moderate, 3 low) |
| Tests | — None present |
| Git history secret scan | 🔴 Found `OPENSEA_API_KEY = 'a221b5fb89fb4ffeb5fbf4fa42cc6532'` (no `.env` ever committed) |

**Build route summary (abridged):**
```
○ (Static)   /, /about, /blog, /faq, /kaijudex, /my-kaiju, /nft, /privacy, /terms, /success, /manifest.json, /apple-icon.png, /sitemap.xml
● (SSG)      /kaijudex/[slug]
ƒ (Dynamic)  /blog/[slug], /kaiju/[tokenId], /api/ipfs/[...path], /api/opensea/[...path], /api/orders, /api/webhook, /api/debug-contentful
First Load JS shared by all: ~1.59 MB  (vendors chunk ~1.54 MB)
```

**Environment variables referenced in code (no `.env.example` exists):**
`NEXT_PUBLIC_THIRDWEB_CLIENT_ID` (required — throws if missing), `NEXT_PUBLIC_MERKLE_MINTER_ADDRESS`, `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SHIPPING_WALLET`, `NEXT_PUBLIC_AIRTABLE_BASE_ID`, `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ACCESS_TOKEN`, `CONTENTFUL_PREVIEW`, `AIRTABLE_API_KEY`, `AIRTABLE_BASE_ID`, `AIRTABLE_TABLE_NAME`, `OPENSEA_API_KEY`, `CUSTOM_KEY`.

---

*Audit performed read-only. No source files were modified, no dependencies upgraded, and no files deleted, in line with the discovery-only brief.*
