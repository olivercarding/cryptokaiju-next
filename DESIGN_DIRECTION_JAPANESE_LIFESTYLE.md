# CryptoKaiju — Japanese Lifestyle Design Direction

> **Status:** Direction exploration — *not* an implementation plan. No app code changes proposed here.
> **Date:** 7 June 2026
> **Companion docs:** [PROJECT_REVIVAL_AUDIT.md](PROJECT_REVIVAL_AUDIT.md) · tracking issue [#1](https://github.com/olivercarding/cryptokaiju-next/issues/1)

---

## 1. Executive summary

CryptoKaiju is, underneath the crypto framing, a **character-led collectible-object brand**: hand-designed vinyl and plush kaiju, each with a name, a personality, an NFC chip, and a verifiable history. That is an unusually good fit for the Japanese-lifestyle world you're pointing at — designer sofubi/vinyl culture, character goods, and the select-shop tradition all live in exactly this space. The opportunity is to stop presenting the site as a *crypto mint* and start presenting it as a **carefully kept catalogue of small monsters that happen to be authenticated on-chain**.

The current site fights this. It leans on dark gradient heroes, particle fields, neon-pink-on-navy, polaroid flip cards, and SaaS pill buttons — energetic and digital, but not warm, not tactile, and not editorial. My earlier Pop Mart prototype moved toward "cute commerce" but was still too pop and too generic. This document proposes three warmer, more grown-up directions and recommends one.

**Recommendation up front:** lead with **Direction 1 — "Field Guide"** (an object-catalogue language built on paper, ink, muted earth accents, mono labels and catalogue numbering), and layer in the **character warmth of Direction 3 ("Companions")** and the **editorial modules of Direction 2 ("City Kaiju")** as supporting systems. Field Guide gives the site a calm, timeless, *careful-object-catalogue* backbone that makes the NFC/provenance details feel like honest specimen documentation rather than crypto jargon — while leaving room for personality and storytelling.

---

## 2. Reference set

The eight references resolve into three "pulls". None should be copied; each contributes a specific lesson.

| Reference | What we borrow | What we must NOT borrow |
|---|---|---|
| **David Horvath / Uglydoll / Bossy Bear** | Simple, imperfect, emotionally-readable characters; soft humour; a world beyond the page; companions not mascots | Childishness; cute-face overload; everything cartoonish |
| **Hobonichi Techo** | The "life book" idea; dense-but-charming detail; flexible modules; real-usage examples; small annotations; pages that reward slow browsing | Over-busy planner density that hurts a first-time visitor |
| **Traveler's Company** | Modular, expandable systems; paper/leather/brass/kraft cues; subtle patina; small labels, stamps and reference marks; utility | Literal travel-journal pastiche |
| **Delfonics / Smith** | Stationery *adjacent* lifestyle; neat product cards; calm typography; curated category systems | Becoming a literal stationery shop |
| **PUEBCO** | Matter-of-fact object language; honest descriptions; object-led photography; muted palettes; useful-but-slightly-odd detail | Cold/industrial styling that loses warmth |
| **POPEYE / "City Boy"** | Editorial sections; curated lists; lifestyle modules; a sense of taste; collected-not-templated pages | Pure magazine with no shop utility |
| **BEAMS / United Arrows** | Curation; product storytelling; warm-but-premium styling; merchandising that feels like a shop + magazine + brand | Corporate fashion-conglomerate gloss |
| **MUJI / Naoto Fukasawa ("super normal")** | Quiet usefulness; calm whitespace; intuitive patterns; decoration only with purpose; "easy to use before it feels designed" | Beige nothingness; sterile minimalism |

**The product reality these must serve (from the codebase):** a Contentful-backed catalogue of "batches" (each = a character design with `type`, `rarity`, `essence`, `series`, `estimatedSupply`, `discoveredDate`, physical + NFT imagery, provenance), an on-chain NFC authenticity lookup, a mystery-box mint, and a Contentful blog. The design language has to make *those specific things* feel considered.

---

## 3. Design principles

Ten principles to hold every decision against:

1. **Object before interface.** The kaiju (the physical thing) is the hero of every screen, not the UI chrome.
2. **Catalogue, not landing page.** Structure reads like a kept archive of objects, with numbering, labels and captions.
3. **Honest over hyped.** Explain the NFC chip, the provenance, the materials plainly. No crypto-bro, no vague lifestyle fog.
4. **Warm neutrals do the work; accents are rare.** Colour is a punctuation mark, not a paint job.
5. **Characterful, not childish.** Personality comes from copy, imperfect marks and small humour — not bubble fonts and cute faces everywhere.
6. **Editorial rhythm.** Vary density: calm hero → dense charming detail → calm again. Reward slow scrolling.
7. **Super-normal usability.** It should feel easy before it feels designed. Real links, clear nav, obvious actions.
8. **Modular and expandable.** Every section is a reusable module; the system should grow with new drops and stories.
9. **Tactile but performant.** Texture and patina via lightweight CSS/SVG, never heavy images or anything that hurts readability or Core Web Vitals.
10. **Mobile and accessible from line one.** Muted palettes must still pass contrast; motion must respect `prefers-reduced-motion`; navigation must be keyboard-first.

---

## 4. Direction one — "Field Guide"

1. **Name:** Field Guide *(an archival catalogue of monsters-as-objects)*
2. **One-sentence concept:** The site is a naturalist's field catalogue — every kaiju is a documented specimen with a number, a label, a habitat and a verified history.
3. **How it should feel:** Calm, tactile, archival, quietly warm; like leafing through a well-made reference book or a Traveler's Company refill, where each object is catalogued with care.
4. **Visual references:** Traveler's Company labels/stamps; PUEBCO matter-of-fact object plates; Delfonics card grids; a museum specimen sheet; kraft tags and brass.
5. **Typography:** Editorial serif for headings + captions (**Fraunces**, soft optical setting, real italics for side-notes); humanist sans for body/UI (**IBM Plex Sans**); **IBM Plex Mono** for catalogue numbers, NFC IDs, specs and labels. Numbering and data are always mono — it reads as "catalogue".
6. **Colour:** Off-white **paper** base (not white), warm **ink** text, muted earth accents (persimmon/kakishibu rust, matcha olive, faded indigo, kraft tan, sora blue). The brand neon pink is **demoted to a rare seal/stamp accent** only.
7. **Layout:** Contact-sheet grids, hairline rules, wide margins, generous gutters; specimen cards with a number top-left and a status stamp; side annotations in the margin; a strong baseline grid.
8. **Components:** SpecimenCard, mono Tag/Label, rubber-stamp StatusMark, AnnotatedHero, ProductPlate (detail), SpecSheet, SideNote.
9. **Motion:** Minimal — gentle fades, 2px lifts, a subtle "ink stamp" press on key actions, light scroll-reveal. Nothing flashy.
10. **Illustration / icon:** Sparse hand-inked line marks, reference ticks, a brand "chop"/seal, rubber-stamp authenticity marks. Imperfect linework as warmth, used sparingly.
11. **Photography / image:** Matter-of-fact object photography on a *consistent* paper/neutral ground, soft grounding shadow, slight warm grade; an NFT "digital twin" plate; detail/scale crops.
12. **Copy tone:** Catalogue captions and honest specs; warm, plain, specific. "Vinyl. NFC-chipped. 1 of ~300. Discovered 2019." Side-notes add charm without hype.
13. **Reuse from current project:** The whole Contentful data model maps perfectly to specimen fields; `KaijuBatchService`, `BlockchainCryptoKaijuService` (lookup = "verify a specimen"), SEO/structured-data, `next/image` config, ISR, the four-repo provenance data.
14. **Replace:** Gradient/particle heroes, polaroid flip cards, pill buttons, dark marketplace styling, hardcoded "427 boxes left", the styled-jsx RainbowKit CSS.
15. **Risks / avoid:** Drifting into beige/sterile (keep ink contrast and the rare accent alive); over-stamping (one seal, not ten); making "catalogue" feel cold rather than warm; contrast failures from muted ink on paper.

---

## 5. Direction two — "City Kaiju"

1. **Name:** City Kaiju *(a curated lifestyle magazine)*
2. **One-sentence concept:** The site is a tasteful lifestyle title where kaiju live among well-chosen everyday things — part shop, part magazine, part brand world.
3. **How it should feel:** Confident, editorial, warm-premium; the POPEYE "City Boy" sense of taste applied to small monsters — features, curation, context.
4. **Visual references:** POPEYE spreads; BEAMS / United Arrows lookbooks and merchandising; magazine feature layouts; styled lifestyle photography.
5. **Typography:** Higher contrast pairing — a confident display grotesque for headlines (e.g. **Schibsted Grotesk** / **Hanken Grotesk**) + an editorial serif with strong italics for features (**Newsreader**) + a clean UI sans. Big type, pull-quotes, issue/feature framing.
6. **Colour:** Cream + ink with a *more confident* accent — the brand red/pink can come back as an editorial spot colour, alongside one or two seasonal editorial colours. Warmer and louder than Field Guide, still curated.
7. **Layout:** Editorial grids with deliberate asymmetry, full-bleed lifestyle photography, magazine modules (features, curated "edits", lists), section dividers, "in this issue" framing.
8. **Components:** FeatureBlock, CuratedList/Edit, Lookbook gallery, PullQuote, product-in-context cards, "shelf edit" carousels.
9. **Motion:** Editorial reveals, restrained parallax on photography, subtle marquee headlines, smooth section transitions.
10. **Illustration / icon:** Minimal — typography and photography lead; a few editorial marks and section glyphs.
11. **Photography / image:** The hero medium — styled, in-context shots (kaiju on desks, shelves, in the city), premium and warm; consistent art direction.
12. **Copy tone:** Magazine voice — features, taste, cultural references, "why this object matters," casual product education.
13. **Reuse from current project:** The Contentful blog is the natural engine for editorial; the rich-text renderers (consolidated) and image pipeline; the batch data as "shop" content.
14. **Replace:** The same dark/gradient/pill system; thin marketing copy; generic stat blocks; the homepage's hardcoded sections become CMS-driven editorial modules.
15. **Risks / avoid:** Becoming all-magazine with no shop clarity; heavy photography dependency (needs real art direction + assets); performance cost of full-bleed imagery; "taste" tipping into pretension.

---

## 6. Direction three — "Companions"

1. **Name:** Companions *(a lived-in character world)*
2. **One-sentence concept:** The site is a small world where each kaiju is a companion with a personality, and visiting feels like meeting them — warm, charming, a little funny.
3. **How it should feel:** Friendly, human, characterful-not-childish; David Horvath's emotional simplicity meets Hobonichi's "life book" — dense, charming, rewarding slow browsing.
4. **Visual references:** Uglydoll / Bossy Bear character worlds; Hobonichi life-book spreads; Japanese character-goods packaging; companion profiles.
5. **Typography:** A warm display with personality (Fraunces in a softer/wonkier setting) + a friendly readable sans; handwritten-style margin notes used *very* sparingly. Type stays grown-up; personality comes from words and marks.
6. **Colour:** Warm and characterful — each kaiju (or world-zone) carries its own muted colour identity over a cohesive warm-neutral base (a re-tuned, muted version of the existing per-element palette). Hobonichi-like colour "tabs."
7. **Layout:** Flexible "life book" modules, margin annotations, real-usage vignettes, character-led sections, a sense of a map/world rather than pages.
8. **Components:** Character card (name, essence, a line of dialogue), CompanionProfile, life-book modules, sticker/note annotations, "world" sections.
9. **Motion:** Gentle character micro-moments (a small idle bob, used sparingly), soft reveals, friendly transitions — always reduced-motion-safe.
10. **Illustration / icon:** The most illustration-led — imperfect hand-drawn line characters and marks, soft humour, companion icons. Highest craft/cost.
11. **Photography / image:** Character-led; product + character art together; playful but tasteful world-building imagery.
12. **Copy tone:** Warm, near-first-person character voice; direct, funny-but-not-twee; companions, not mascots.
13. **Reuse from current project:** The existing per-element background tokens and character imagery; `essence`/character fields in Contentful; the lore the brand already has.
14. **Replace:** Neon energy and pill UI; anything that reads "toy brand for kids"; the polaroid gimmick (replace with character-forward cards).
15. **Risks / avoid:** Sliding into childish/toy-brand territory (the loudest risk); illustration cost and consistency; cute-face overload; personality making the *product* harder to understand.

---

## 7. Recommended direction

**Lead with Field Guide, enriched by Companions warmth and City Kaiju editorial.**

Why Field Guide as the backbone:

- **It delivers your single clearest ask** — "a careful object catalogue, not a SaaS landing page." Numbering, labels, specimen cards and catalogue rhythm *are* that, structurally.
- **It re-frames the crypto without hiding it.** NFC ID, contract address, supply and provenance stop being crypto jargon and become *specimen documentation* — honest, premium, trust-building. This is the most credible way to present "physical NFT" to a non-crypto audience.
- **It fits the data you already have.** The Contentful batch model and the on-chain lookup slot into a catalogue/specimen language with almost no conceptual translation.
- **It's the most timeless and the most differentiated** — from generic SaaS, from crypto marketplaces, and from my rejected Pop Mart attempt. It will age well.
- **It's the calmest base to build on.** Per MUJI/super-normal, the structure should feel easy first; Field Guide is inherently calm, then personality and editorial are layered *in* rather than fighting the layout.

Why not lead with the other two: **Companions** is the soul but, led alone, it's the highest risk for childishness and the highest illustration cost — better as the *warmth layer* (character voice, imperfect marks, a companion moment per page). **City Kaiju** is the most asset-hungry (it lives or dies on photography and editorial cadence) — better as the *content layer* (a stories/edit module, drop features) once there's material to fill it.

**So the system is:** a Field-Guide skeleton → Companions personality in copy, marks and one character moment per key page → City-Kaiju editorial modules for stories and curation. One coherent world, three reinforcing registers.

---

## 8. Homepage proposal

A calm-dense-calm editorial rhythm. Each block is a reusable module (CMS-driven where possible).

1. **Annotated hero.** Off-white paper, one confident line of copy, and a single hero kaiju photographed on a neutral ground with small mono annotations pointing to real details ("NFC chip — tap to verify", "hand-finished vinyl", "1 of ~300"). Quiet confidence; no gradient, no particles. One small character moment (a line of the kaiju's "voice").
2. **"What it actually is."** An honest, near-diagrammatic explainer of the physical-toy ↔ NFC ↔ NFT link. Plain language. This replaces the assumption that visitors already understand "connected collectibles."
3. **The Catalogue (Kaijudex preview).** A contact-sheet of specimen cards — the heart of the site — with a "view the full catalogue" link.
4. **How it works.** Three calm steps (choose / reveal / receive), editorial, with small annotations. Real, not hyped.
5. **Featured specimen.** One kaiju given a full editorial plate — story, materials, provenance, character voice. Rewards slow browsing (Hobonichi).
6. **From the world (editorial strip).** Latest stories/drops from Contentful — the City Kaiju module. Curated, not a generic blog feed.
7. **Provenance & trust band.** Since 2018, contract address, authentication, OpenSea — presented as a quiet "colophon" of credibility, not badges.
8. **Footer / colophon.** Catalogue-style: navigation, a brand seal, contract, social, newsletter. Calm and complete.

---

## 9. Design system proposal

### Foundations
Token-driven (CSS custom properties + Tailwind v4 `@theme`), built once and consumed everywhere. Layers: **colour roles**, **type scale**, **spacing scale**, **radii**, **elevation**, **motion**, **texture**.

### Suggested colour palette
Roles first; the brand neon pink is intentionally demoted to a rare seal.

| Role | Value (approx) | Use |
|---|---|---|
| Paper (page) | `#F5F1E8` warm kinari | Default background, replaces pure white |
| Paper raised | `#FBF8F1` | Cards, plates |
| Ink | `#23211C` warm near-black | Body + headings (passes AA on paper) |
| Ink soft | `#5C574E` | Secondary text, captions |
| Hairline | `#DBD3C2` kraft | Borders, rules, dividers |
| Indigo (structure) | `#27324B` (tamed brand navy) | Links, structural accents |
| Persimmon (primary accent) | `#B0552F` kakishibu | Primary CTAs, key emphasis |
| Matcha (secondary) | `#6E7152` | Secondary accent, tags |
| Sora (tertiary) | `#7C97A8` | Quiet highlights, water/ghost types |
| Kraft (warm) | `#C7B79A` | Backings, kraft surfaces |
| Seal red (rare) | `#D8472B` | The "chop"/featured stamp only — the demoted pink's heir |

Notes: keep **per-type tints** (the existing ghost/water/fire/etc. idea) but **re-tune them muted** so cards read as a coherent earthy set, not candy. Text colour is always Ink or Ink-soft; accents are for marks, borders, large type and non-text — verified against WCAG AA.

### Suggested type pairing
- **Fraunces** (variable) — editorial display + captions; soft optical setting; italics for side-notes.
- **IBM Plex Sans** — body and UI.
- **IBM Plex Mono** — catalogue numbers, NFC IDs, specs, labels.
- (Future-only: **IBM Plex Sans JP** if real Japanese copy is ever needed — never as decoration.)
- Loaded via `next/font` with limited weights / variable axes to control payload.

### Suggested spacing system
8pt base. Scale: `4, 8, 12, 16, 24, 32, 48, 64, 96, 128`. Container max `1200–1280px`, generous gutters (`24–48px`). Body line-height `1.6`, measure `~66ch` for editorial text. A visible baseline rhythm.

### Suggested button styles
- **Primary:** solid persimmon (or ink), small radius (`4px`), medium-weight label, subtle press/`translateY(1px)` — *not* a pill, *not* a gradient.
- **Secondary:** paper with a 1px kraft hairline (a "tag" button).
- **Tertiary:** underlined ink text link.
- **Stamp variant:** for special moments (mint, verify) — a seal-style press.

### Suggested card styles
**SpecimenCard:** raised paper, 1px kraft hairline, radius `6–8px`, generous padding; mono catalogue number top-left; small status stamp; object on a consistent neutral ground; caption = name (Fraunces) + essence (Plex italic) + a mono spec row (`type · ~supply · rarity`). Flat with at most a faint grounding shadow. No rotation, no heavy drop-shadow, no flip gimmick — a gentle physical↔NFT cross-fade at most.

### Suggested image treatment
Consistent neutral/paper studio ground; honest, object-led framing; soft grounding shadow; slight warm grade; an NFT "digital twin" plate; detail/scale crops. All via `next/image`, lazy below the fold, prefer transparent or consistent grounds. (This is the one content dependency the direction leans on — see Open Questions.)

### Suggested icon & illustration treatment
A small hand-inked line set (imperfect, warm), reference ticks, a brand seal/chop, rubber-stamp status marks (Authenticated / Mintable / Sold Out). Inline SVG, sparing. One or two character line-drawings as warmth — never a wall of cute faces.

### Suggested motion principles
Gentle fades (200–300ms ease-out), 2–4px card lifts, light staggered scroll-reveal, an "ink stamp" press on key actions, calm page transitions. No particle fields, no aggressive parallax. `prefers-reduced-motion` disables transforms and reveals.

---

## 10. Component proposal

Concrete, reusable component list (the build target):

- **Layout:** `TopNav`, `Colophon` (footer), `Container`, `Section`, `Grid`, `SideNote`.
- **Primitives:** `Button` (primary/secondary/tertiary/stamp), `Tag` (mono label), `StatusStamp`, `Stat`, `Prose` (rich text), `Seal`.
- **Catalogue:** `SpecimenCard`, `CatalogueGrid`, `FilterRail`, `RarityMark`.
- **Detail:** `ProductPlate` (detail hero), `SpecSheet`, `ProvenancePanel` (NFC + contract + history), `RelatedSpecimens`.
- **Editorial:** `AnnotatedHero`, `FeatureBlock`, `CuratedList`, `EditorialStrip`, `PullQuote`.
- **Commerce/trust:** `LookupField` (NFC/token verify), `MintPanel`, `ProvenanceBand`, `Newsletter`.

Navigation structure (super-normal, real links — *not* the current `<button onClick={router.push}>`):
**Catalogue** (Kaijudex) · **Get one** (mint) · **Stories** (blog) · **Verify** (NFC lookup) · **About** — with the wallet/connect tucked to the right. Mobile: a simple sheet, generous tap targets.

---

## 11. Content and copy guidance

- **Explain the product in plain words, early and often.** A first-time visitor should understand "a real toy with a chip that links it to an NFT you own" within seconds.
- **Captions and side-notes carry the charm** (Hobonichi): small, specific, human. "This one glows. We didn't plan that — it just turned out better."
- **Specs are honest and mono** (PUEBCO): material, type, supply, discovered date, NFC, contract.
- **Character voice, used in small doses** (Horvath): a line per kaiju, warm and a little funny — never baby-talk.
- **Editorial pieces have a reason to exist** (POPEYE/BEAMS): drop stories, "how people keep theirs," collector notes.
- **Kill the hype:** no "revolutionary," no "world's first" as a crutch, no vague lifestyle copy that doesn't explain the object.

---

## 12. Motion guidance

- Default to **stillness**; motion is a small reward, not a feature.
- **Allowed:** fades, 2–4px lifts, staggered reveal-on-scroll, ink-stamp press, cross-fade physical↔NFT.
- **Avoid:** particle fields, looping idle animations everywhere, parallax-heavy heroes, anything that delays interaction.
- **Always** gate transforms/reveals behind `prefers-reduced-motion: no-preference`.
- Keep motion off the critical rendering path; never block content on animation.

---

## 13. Implementation phases

> For when we *do* build — kept out of scope for this document, listed so the direction is actionable.

- **Phase 0 — Foundations:** colour/type/spacing/motion tokens; `next/font` setup; base primitives (`Button`, `Tag`, `StatusStamp`, `Container`, `Section`, `SpecimenCard`); `TopNav` + `Colophon`; **code-split the Web3 provider out of the global layout** (kills the ~1.6 MB everywhere problem so catalogue pages are light).
- **Phase 1 — The Catalogue:** Kaijudex list + specimen detail (`ProductPlate`, `SpecSheet`, `ProvenancePanel`). The heart of the site; wired to real Contentful + the on-chain lookup.
- **Phase 2 — Homepage:** annotated hero + the editorial modules, CMS-driven.
- **Phase 3 — Get one / Verify:** the mint and NFC-lookup flows in the calm, honest, trust-first language (the conversion + credibility path).
- **Phase 4 — Stories + About + legal:** editorial system (consolidate the four rich-text renderers into one `Prose`), About as brand-world, legal pages.
- **Phase 5 — QA & launch:** accessibility audit, mobile pass, performance budget, photography/content production, SEO/OG images, analytics, redirect verification.

---

## 14. Do not do

1. **Do not** ship a generic SaaS template (no pill-button-and-gradient hero kit).
2. **Do not** overdo beige minimalism — keep ink contrast and the rare accent alive; calm ≠ empty.
3. **Do not** literally become a stationery brand — borrow the world, don't cosplay it.
4. **Do not** make it childish — no bubble fonts, no cute-face overload.
5. **Do not** use fake Japanese clichés (cherry blossoms, torii, "zen") as decoration.
6. **Do not** scatter random kanji/Japanese text as ornament — if Japanese appears, it must be real and purposeful.
7. **Do not** copy MUJI / Hobonichi / Traveler's Company / PUEBCO / POPEYE / BEAMS / United Arrows directly — synthesise, don't trace.
8. **Do not** add texture or illustration that harms performance or readability (lightweight CSS/SVG only; test CWV).
9. **Do not** let playful details make the product harder to understand — clarity wins every tie.
10. **Do not** use vague lifestyle copy that fails to explain what the object actually is and does.

---

## 15. Open questions

1. **Photography.** This direction leans on consistent, object-led product photography (and ideally transparent or consistent-ground packshots). Do you have, or can you produce, a coherent shoot? This is the biggest dependency.
2. **The brand pink.** Are you happy demoting `#ff005c` to a rare seal accent, or is bright pink a non-negotiable brand equity we must keep more present?
3. **Character craft.** Who can draw the imperfect line marks / seal / one-line character voices — and how much of that appetite is there (it's the difference between "Field Guide" and "Field Guide + Companions")?
4. **Editorial cadence.** Is there content/time to feed a City Kaiju "Stories" module regularly, or should it stay light to start?
5. **Primary CTA.** Should the homepage push **mint** first, or the **catalogue** first? (Affects hero hierarchy.)
6. **Voice owner.** Who signs off copy tone — and do you want first-person character voice, or third-person catalogue voice, as the default register?
7. **Scope & sequence.** Catalogue-first (recommended) or homepage-first? And dark mode — needed, or paper-only?
8. **Fate of the prototype.** The `feat/design-system-kaijudex-prototype` branch (Pop Mart direction) — archive it, or salvage its *engineering* scaffolding (token architecture, primitives, code-split approach) under this new skin?

---

*Use the references as inspiration, not templates. The goal is a CryptoKaiju that feels like a kept catalogue of small monsters — warm, careful, honest, and quietly confident — that happens to be authenticated on-chain.*
