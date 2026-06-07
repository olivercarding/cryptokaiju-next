// src/app/styleguide/page.tsx
// Living styleguide for the CryptoKaiju design system. Renders each building
// block from @/components/ui/system. Plain documentation labels (no eyebrows).
import type { ReactNode } from 'react'
import {
  Container,
  Button,
  Tag,
  SpecimenCard,
  SiteHeader,
  Hero,
  SpecimenDetail,
  SiteFooter,
  SAMPLE_SPECIMENS,
} from '@/components/ui/system'
import { Check } from 'lucide-react'

function Stage({ label, children, plain = false }: { label: string; children: ReactNode; plain?: boolean }) {
  return (
    <Container className="py-9">
      <h2 className="mb-4 text-sm font-semibold text-[var(--k-ink-soft)]">{label}</h2>
      <div className={plain ? '' : 'overflow-hidden rounded-[4px] border border-[var(--k-line)] bg-[var(--k-surface)] p-8'}>
        {children}
      </div>
    </Container>
  )
}

const FILTERS = ['All', 'Vinyl', 'Plush', 'Common', 'Rare', 'Ultra Rare', 'Legendary']

export default function StyleguidePage() {
  return (
    <>
      <Container className="pb-2 pt-12">
        <h1 className="k-display text-4xl font-extrabold">CryptoKaiju design system</h1>
        <p className="mt-2 max-w-xl text-[var(--k-ink-soft)]">
          The building blocks for the redesign. Neutral off-white, off-black, hot pink and brand navy.
          Bricolage Grotesque for display, IBM Plex for body and labels. One radius, one accent.
        </p>
      </Container>

      <Stage label="Navigation" plain>
        <div className="overflow-hidden rounded-[4px] border border-[var(--k-line)]">
          <SiteHeader />
        </div>
      </Stage>

      <Stage label="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Mint a mystery box</Button>
          <Button variant="secondary">Verify a chip</Button>
          <Button variant="outline">Browse the catalogue</Button>
          <a href="#" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--k-pink)] hover:gap-1.5">
            Read the story <span aria-hidden>→</span>
          </a>
        </div>
      </Stage>

      <Stage label="Tags and status">
        <div className="flex flex-wrap items-center gap-2.5">
          <Tag tone="ink">Vinyl</Tag>
          <Tag tone="pink">Legendary</Tag>
          <Tag>Plush</Tag>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--k-ink-soft)]">
            <Check className="h-3.5 w-3.5 text-[var(--k-pink)]" /> Authenticated on-chain
          </span>
        </div>
      </Stage>

      <Stage label="Specimen card">
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {SAMPLE_SPECIMENS.slice(0, 4).map((s, i) => (
            <SpecimenCard key={s.id} specimen={s} index={i + 1} />
          ))}
        </div>
      </Stage>

      <Stage label="Filters">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f, i) => (
            <button
              key={f}
              className={`rounded-[4px] px-3.5 py-1.5 text-sm font-medium ${
                i === 0
                  ? 'bg-[var(--k-pink)] text-white'
                  : 'border border-[var(--k-line)] bg-[var(--k-surface)] text-[var(--k-ink-soft)] hover:border-[var(--k-ink)]/30 hover:text-[var(--k-ink)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </Stage>

      <Stage label="Catalogue grid">
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {SAMPLE_SPECIMENS.map((s, i) => (
            <SpecimenCard key={s.id} specimen={s} index={i + 1} />
          ))}
        </div>
      </Stage>

      <Stage label="Hero" plain>
        <Hero />
      </Stage>

      <Stage label="Product detail">
        <SpecimenDetail specimen={SAMPLE_SPECIMENS[1]} />
      </Stage>

      <Stage label="Footer" plain>
        <div className="overflow-hidden rounded-[4px] border border-[var(--k-line)]">
          <SiteFooter />
        </div>
      </Stage>
    </>
  )
}
