// src/components/ui/system.tsx
// CryptoKaiju design system — components. Built to the locked "house style"
// and the taste-skill anti-slop rules: neutral palette, one radius, no
// section-number eyebrows, no pills overlaid on images, spec cards (not
// hairline tables), no em-dashes. Render inside a `.ck` root (see tokens.css).
import Image from 'next/image'
import { Check, ArrowRight } from 'lucide-react'

const R = 'rounded-[4px]' // the one locked radius

/* -------------------------------------------------------------- Types ---- */
export interface Specimen {
  id: string
  slug: string
  name: string
  type: 'Plush' | 'Vinyl'
  rarity: 'Common' | 'Rare' | 'Ultra Rare' | 'Legendary'
  essence: string
  physicalImage: string
  nftImage?: string
  availability: 'Mintable' | 'Secondary'
  estimatedSupply?: number
  featured?: boolean
}

/* ----------------------------------------------------------- Primitives -- */
export function Container({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <div className={`mx-auto w-full max-w-6xl px-6 ${className}`}>{children}</div>
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline'
}
export function Button({ variant = 'primary', className = '', children, ...rest }: ButtonProps) {
  const styles = {
    primary: 'bg-[var(--k-pink)] text-white hover:brightness-105 active:translate-y-[1px]',
    secondary: 'bg-[var(--k-navy)] text-white hover:brightness-110 active:translate-y-[1px]',
    outline: 'border border-[var(--k-ink)]/20 bg-[var(--k-surface)] text-[var(--k-ink)] hover:border-[var(--k-ink)]',
  }[variant]
  return (
    <button className={`${R} px-5 py-2.5 text-sm font-semibold ${styles} ${className}`} {...rest}>
      {children}
    </button>
  )
}

export function Tag({ tone = 'neutral', children }: { tone?: 'neutral' | 'ink' | 'pink'; children: React.ReactNode }) {
  const styles = {
    neutral: 'border border-[var(--k-line)] bg-[var(--k-surface)] text-[var(--k-ink-soft)]',
    ink: 'bg-[var(--k-ink)] text-white',
    pink: 'bg-[var(--k-pink)] text-white',
  }[tone]
  return <span className={`${R} px-2.5 py-1 text-xs font-semibold ${styles}`}>{children}</span>
}

/* ------------------------------------------------------- SpecimenCard ---- */
export function SpecimenCard({ specimen, index }: { specimen: Specimen; index: number }) {
  const num = String(index).padStart(3, '0')
  const available = specimen.availability === 'Mintable'
  return (
    <a href={`/kaijudex/${specimen.slug}`} className={`group block overflow-hidden border border-[var(--k-line)] bg-[var(--k-surface)] ${R} transition-transform duration-200 hover:-translate-y-0.5 hover:border-[var(--k-ink)]/25`}>
      <div className="relative aspect-square bg-[var(--k-paper)]">
        <Image src={specimen.physicalImage} alt={specimen.name} fill sizes="(max-width:768px) 50vw, 25vw" className="object-contain p-6 transition-opacity duration-300 group-hover:opacity-0" />
        {specimen.nftImage && (
          <Image src={specimen.nftImage} alt={`${specimen.name}, digital`} fill sizes="(max-width:768px) 50vw, 25vw" className="object-contain p-8 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        )}
      </div>
      <div className="border-t border-[var(--k-line)] p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="k-display text-lg font-bold">{specimen.name}</h3>
          <span className="k-mono text-xs text-[var(--k-ink-soft)]">{num}</span>
        </div>
        <p className="mt-1 line-clamp-1 text-sm text-[var(--k-ink-soft)]">{specimen.essence}</p>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--k-ink-soft)]">{specimen.type}, {specimen.rarity}</span>
          <span className={`text-xs font-semibold ${available ? 'text-[var(--k-pink)]' : 'text-[var(--k-ink-soft)]'}`}>{available ? 'Mintable' : 'Secondary'}</span>
        </div>
      </div>
    </a>
  )
}

/* ----------------------------------------------------------- SiteHeader -- */
export function SiteHeader() {
  const links = ['Catalogue', 'Mint', 'Stories', 'Verify', 'About']
  return (
    <header className="flex h-16 items-center justify-between gap-4 border-b border-[var(--k-line)] bg-[var(--k-paper)] px-5">
      <Image src="/images/cryptokaiju-logo.png" alt="CryptoKaiju" width={150} height={75} className="h-8 w-auto" priority />
      <nav className="hidden items-center gap-7 md:flex">
        {links.map((l) => (
          <a key={l} href="#" className="text-sm font-medium text-[var(--k-ink)] hover:text-[var(--k-pink)]">{l}</a>
        ))}
      </nav>
      <Button className="!py-2">Connect wallet</Button>
    </header>
  )
}

/* ----------------------------------------------------------------- Hero -- */
export function Hero() {
  return (
    <div className={`grid items-stretch overflow-hidden border border-[var(--k-line)] ${R} md:grid-cols-[1fr_0.85fr]`}>
      <div className="flex flex-col justify-center bg-[var(--k-surface)] px-8 py-12 md:px-10">
        <h1 className="k-display text-5xl font-extrabold leading-[0.95] md:text-6xl">
          Real monsters,
          <br />
          kept on a <span className="text-[var(--k-pink-bright)]">shelf.</span>
        </h1>
        <p className="mt-5 max-w-md text-base leading-relaxed text-[var(--k-ink-soft)]">
          Hand-made vinyl and plush kaiju. A chip inside each one proves the toy on your shelf is the real thing, not a screenshot.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Button className="!py-3">Browse the catalogue</Button>
          <Button variant="outline" className="!py-3">How it works</Button>
        </div>
      </div>
      <div className="relative flex items-center justify-center bg-[var(--k-navy)] p-8">
        <Image src="/images/genesis.png" alt="Genesis, a CryptoKaiju" width={460} height={460} className="h-auto w-[82%] max-w-[340px] object-contain drop-shadow-[0_22px_30px_rgba(0,0,0,0.35)]" priority />
      </div>
    </div>
  )
}

/* --------------------------------------------------- SpecimenDetail ------ */
export function SpecimenDetail({ specimen }: { specimen: Specimen }) {
  const specs: Array<[string, string]> = [
    ['Type', specimen.type],
    ['Rarity', specimen.rarity],
    ['Edition', `1 of about ${specimen.estimatedSupply}`],
    ['Year', '2019'],
  ]
  const trust = ['Tap the NFC chip to verify it is genuine', 'Ownership recorded on Ethereum', 'Hand-finished vinyl, made in small runs']
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className={`relative aspect-square overflow-hidden border border-[var(--k-line)] bg-[var(--k-navy)] ${R}`}>
        <Image src={specimen.physicalImage} alt={specimen.name} fill className="object-contain p-10" />
      </div>
      <div className="flex flex-col justify-center">
        <h2 className="k-display text-4xl font-extrabold">{specimen.name}</h2>
        <p className="mt-3 text-base leading-relaxed text-[var(--k-ink-soft)]">
          A quiet one. Cast in a vinyl that holds a soft phosphor, so it keeps a little light long after you switch off.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          {specs.map(([k, v]) => (
            <div key={k} className={`border border-[var(--k-line)] bg-[var(--k-surface)] p-3 ${R}`}>
              <div className="text-xs text-[var(--k-ink-soft)]">{k}</div>
              <div className="k-display mt-0.5 text-lg font-bold">{v}</div>
            </div>
          ))}
        </div>
        <ul className="mt-5 space-y-2">
          {trust.map((t) => (
            <li key={t} className="flex items-start gap-2 text-sm text-[var(--k-ink-soft)]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--k-pink)]" /> {t}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button className="!py-3">Get this one</Button>
          <Button variant="secondary" className="!py-3">Verify a chip</Button>
        </div>
      </div>
    </div>
  )
}

/* ----------------------------------------------------------- SiteFooter -- */
export function SiteFooter() {
  const cols: Array<[string, string[]]> = [
    ['Catalogue', ['All specimens', 'Vinyl', 'Plush', 'New arrivals']],
    ['Learn', ['How it works', 'Verify a chip', 'About', 'FAQ']],
    ['Community', ['Stories', 'Discord', 'Instagram', 'X']],
  ]
  return (
    <div className="border-t border-[var(--k-line)] bg-[var(--k-paper)] px-6 py-12">
      <div className="grid gap-10 md:grid-cols-4">
        <div>
          <Image src="/images/cryptokaiju-logo.png" alt="CryptoKaiju" width={160} height={80} className="h-9 w-auto" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[var(--k-ink-soft)]">
            Hand-made monster toys, each linked to an NFT you actually own. Making them since 2018.
          </p>
        </div>
        {cols.map(([t, items]) => (
          <div key={t}>
            <div className="text-sm font-semibold text-[var(--k-ink)]">{t}</div>
            <ul className="mt-3 space-y-2">
              {items.map((i) => (
                <li key={i}><a href="#" className="text-sm text-[var(--k-ink-soft)] hover:text-[var(--k-ink)]">{i}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-10 border-t border-[var(--k-line)] pt-5 text-sm text-[var(--k-ink-soft)]">
        © 2026 CryptoKaiju, Big Monster Ltd.
      </div>
    </div>
  )
}

/* -------------------------------------------- Sample data (styleguide) --- */
export const SAMPLE_SPECIMENS: Specimen[] = [
  { id: '001', slug: 'genesis', name: 'Genesis', type: 'Vinyl', rarity: 'Legendary', essence: 'Where it all began', physicalImage: '/images/genesis-physical.png', nftImage: '/images/Genesis-NFT.png', availability: 'Secondary', estimatedSupply: 130, featured: true },
  { id: '002', slug: 'uri', name: 'Uri', type: 'Vinyl', rarity: 'Ultra Rare', essence: 'Glows in the dark', physicalImage: '/images/Uri_product_shot.png', nftImage: '/images/Ghost1.png', availability: 'Mintable', estimatedSupply: 300, featured: true },
  { id: '003', slug: 'dogejira', name: 'Dogejira', type: 'Vinyl', rarity: 'Rare', essence: 'Much wow, very rare', physicalImage: '/images/dogejira-physical.png', nftImage: '/images/dogejira.png', availability: 'Secondary', estimatedSupply: 220 },
  { id: '004', slug: 'mr-wasabi', name: 'Mr Wasabi', type: 'Plush', rarity: 'Rare', essence: 'A spicy little legend', physicalImage: '/images/mr-wasabi-physical.png', nftImage: '/images/mr-wasabi.png', availability: 'Secondary', estimatedSupply: 150 },
  { id: '005', slug: 'spangle', name: 'Spangle', type: 'Vinyl', rarity: 'Ultra Rare', essence: 'Star-spangled spirit', physicalImage: '/images/spangle-physical.png', nftImage: '/images/spangle.png', availability: 'Secondary', estimatedSupply: 88 },
  { id: '006', slug: 'sushi', name: 'Sushi', type: 'Vinyl', rarity: 'Rare', essence: 'Fresh from the reef', physicalImage: '/images/sushi-physical.png', nftImage: '/images/sushi.png', availability: 'Secondary', estimatedSupply: 200 },
  { id: '007', slug: 'spooky', name: 'Spookymon', type: 'Plush', rarity: 'Common', essence: 'Cuddly by day, eerie by night', physicalImage: '/images/spookymon-physical.png', nftImage: '/images/spookymon.png', availability: 'Mintable', estimatedSupply: 666 },
  { id: '008', slug: 'jaiantokoin', name: 'Jaiantokoin', type: 'Vinyl', rarity: 'Common', essence: 'The gentle giant', physicalImage: '/images/jaiantokoin-physical.png', nftImage: '/images/jaiantokoin.png', availability: 'Secondary', estimatedSupply: 400 },
]
