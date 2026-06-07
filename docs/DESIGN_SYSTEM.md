# CryptoKaiju Design System

The foundation for the redesign. A small, opt-in system that the app adopts page
by page. Live styleguide: **`/styleguide`** (noindex).

> Design direction and the three explored options are documented in
> [`../DESIGN_DIRECTION_JAPANESE_LIFESTYLE.md`](../DESIGN_DIRECTION_JAPANESE_LIFESTYLE.md).
> This file is the implemented system.

## How to adopt it

The system is **scoped to a `.ck` root** so it never affects pages that have not
been rebuilt yet. To use it on a page:

```tsx
import '@/components/ui/tokens.css'
import { display, body, mono } from '@/lib/ui/fonts'

<div className={`ck ${display.variable} ${body.variable} ${mono.variable}`}>
  {/* design-system components */}
</div>
```

(See [`src/app/styleguide/layout.tsx`](../src/app/styleguide/layout.tsx) for the
canonical setup.)

## Tokens — [`src/components/ui/tokens.css`](../src/components/ui/tokens.css)

| Token | Value | Use |
|---|---|---|
| `--k-paper` | `#f6f6f4` | Page background (neutral off-white, **not** warm cream) |
| `--k-surface` | `#ffffff` | Cards, panels |
| `--k-ink` | `#18181b` | Text (off-black, not pure `#000`) |
| `--k-ink-soft` | `#57575e` | Secondary text (neutral grey) |
| `--k-line` | `#e6e5e1` | Hairlines, borders |
| `--k-pink` | `#e8004f` | **Functional** pink — buttons, links, small text. AA-safe (4.62:1 on white) |
| `--k-pink-bright` | `#ff005c` | **True brand** pink — logo and large display only |
| `--k-navy` | `#1b2150` | Brand navy — bold blocks, secondary buttons |
| `--k-radius` | `4px` | The one locked corner radius |

**One accent (pink), one structural dark (navy), neutral everything else.** The
bright brand pink fails WCAG AA for body text (3.88:1), so interactive/small uses
take the slightly deeper `--k-pink`; the logo and big display keep `--k-pink-bright`.

## Type — [`src/lib/ui/fonts.ts`](../src/lib/ui/fonts.ts)

- **Display:** Bricolage Grotesque (`.k-display`) — characterful sans, deliberately not the default editorial serif.
- **Body / UI:** IBM Plex Sans.
- **Labels / data:** IBM Plex Mono (`.k-mono`) — used sparingly (catalogue numbers, specs).

## Components — [`src/components/ui/system.tsx`](../src/components/ui/system.tsx)

`Container` · `Button` (`primary` / `secondary` / `outline`) · `Tag` (`neutral` / `ink` / `pink`) · `SpecimenCard` · `SiteHeader` · `Hero` · `SpecimenDetail` · `SiteFooter`. The `Specimen` type and `SAMPLE_SPECIMENS` (styleguide data) live here too; in the real app, `Specimen` maps onto the Contentful `LocalKaijuBatch`.

## House rules (kept to avoid the "AI template" look)

Informed by the installed `design-taste-frontend` and `hallmark` skills:

- Neutral palette, **not** the warm-cream / brass premium-consumer default.
- **No section-number eyebrows** (`01 · …`) or mono micro-meta strips above every block.
- **No pills, ribbons or stamps overlaid on product images** — captions sit below the image.
- **Spec cards, not** hairline-under-every-row tables.
- **One** corner radius, **one** accent colour, used everywhere.
- **Zero em-dashes** in any user-visible string. Middle-dots rationed.
- Real images (the kaiju photography), never div-based fakes.

## What this does not change yet

This foundation is additive. The live site keeps its current styling until each
page is rebuilt on the system. Tracked next:

1. **Code-split the Web3 provider** out of the root layout (the ~1.6 MB First Load on every page). Done separately because it can affect wallet flows and needs testing.
2. Rebuild **Kaijudex** (list + detail) on the system, wired to Contentful.
3. Home, mint/verify, stories, then legal/about.
4. Custom character illustration — the one thing CSS cannot supply and the last step to make it fully un-clonable.
