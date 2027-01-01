// Card payments and sign-in without a wallet: the wallet list, sending
// transactions without the wallet library's bundled payment window, and the
// rules that keep a sent payment from ever being reported as "not charged".
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const path = `${dir}/${name}`
    if (statSync(join(ROOT, path)).isDirectory()) return name === '__tests__' || name === 'test' ? [] : sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) ? [path] : []
  })
}
const source = sourceFiles('src').map(path => ({ path, text: read(path) }))
const using = (pattern: RegExp) => source.filter(file => pattern.test(file.text)).map(file => file.path).sort()

/** The body of a function declared as `const name = async (...) => {`, up to the next blank-line-separated section comment. */
function handler(text: string, name: string, endMarker: string): string {
  const start = text.indexOf(`const ${name} = async`)
  const end = text.indexOf(endMarker, start)
  expect(start, name).toBeGreaterThan(-1)
  expect(end, endMarker).toBeGreaterThan(start)
  return text.slice(start, end)
}

describe('the connect window', () => {
  const engine = read('src/lib/wallet/engine.ts')

  it('offers sign-in without a wallet first, then wallet apps', async () => {
    const { SOCIAL_SIGN_INS } = await import('@/lib/wallets')
    expect([...SOCIAL_SIGN_INS]).toEqual(['google', 'apple', 'facebook'])
    expect(engine).toMatch(/email: true,/)
    expect(engine).toMatch(/socials: \[\.\.\.SOCIAL_SIGN_INS\],/)
    expect(engine).toMatch(/emailShowWallets: true,/)
    expect(engine).toMatch(/connectMethodsOrder: \['email', 'social', 'wallet'\]/)
    // MetaMask, Coinbase Wallet and Rainbow are pinned first, in that order.
    const { FEATURED_WALLET_IDS } = await import('@/lib/wallets')
    expect(FEATURED_WALLET_IDS).toHaveLength(3)
    expect(FEATURED_WALLET_IDS[0]).toMatch(/^c57ca95b/)
    expect(FEATURED_WALLET_IDS[1]).toMatch(/^fd20dc42/)
    expect(FEATURED_WALLET_IDS[2]).toMatch(/^1ae92b26/)
    for (const id of FEATURED_WALLET_IDS) expect(id).toMatch(/^[0-9a-f]{64}$/)
    expect(engine).toMatch(/featuredWalletIds: \[\.\.\.FEATURED_WALLET_IDS\],/)
  })

  it('gives a wallet made by signing in an ordinary account, on mainnet only', () => {
    // The mint list is checked against the address, so it must not be a contract account.
    expect(engine).toMatch(/defaultAccountTypes: \{ eip155: 'eoa' \}/)
    expect(engine).toMatch(/networks: \[mainnet\],/)
    expect(engine).toMatch(/enableNetworkSwitch: false,/)
  })

  it("leaves the wallet service's optional usage tracking off", () => {
    // It still reports that it started and that a wallet connected; the privacy policy says so.
    expect(engine).toMatch(/analytics: false,/)
  })

  it('is set up in one file, which is only ever loaded on demand', () => {
    expect(using(/from '(@reown\/|@wagmi\/|wagmi)/)).toEqual(['src/lib/wallet/engine.ts'])
    // Everything else may know its types, but only the store loads it, and lazily.
    expect(using(/^import (?!type )[^\n]*(wallet\/engine|\.\/engine)'/m)).toEqual([])
    expect(using(/import\('(\.\/engine|@\/lib\/wallet\/engine)'\)/)).toEqual(['src/lib/wallet/store.ts'])
  })
})

describe('the payment window stays out of the pages that do not open it', () => {
  it('no page uses the send hook or a component that bundles the payment window', () => {
    expect(using(/\b(useSendTransaction|useSendBatchTransaction|TransactionButton|TransactionWidget|CheckoutWidget|PayEmbed)\b/)).toEqual([])
  })

  it('the purchase window is opened from one file, loaded only when someone opens it', () => {
    expect(using(/\.openTopUp\(\)/)).toEqual(['src/components/checkout/TopUpDialog.tsx'])
    const importers = using(/(from |import\()'@\/components\/checkout\/TopUpDialog'/)
    expect(importers).toEqual(['src/app/success/page.tsx', 'src/components/home/HeroSection.tsx'])
    for (const path of importers) {
      const text = read(path)
      expect(text, path).toMatch(/dynamic\(\(\) => import\('@\/components\/checkout\/TopUpDialog'\), \{ ssr: false \}\)/)
      expect(text, path).not.toMatch(/^import [^\n]*TopUpDialog/m)
      expect(text, path).toMatch(/\{showTopUp && \(\s*<TopUpDialog/)
    }
  })

  it('the top-up says how much is needed, and reads the balance again when the purchase window closes', () => {
    const dialog = read('src/components/checkout/TopUpDialog.tsx')
    // The wallet service's purchase window cannot be given the amount, so this one shows it.
    expect(dialog).toMatch(/<strong data-top-up-amount>\{amountEth\} ETH<\/strong>/)
    expect(dialog).toMatch(/Choose ETH on the Ethereum network there[\s\S]{0,60}buy at least \{amountEth\} ETH/)
    // It does not say when a purchase finished either: closing it re-reads the balance.
    expect(dialog).toMatch(/wallet\.onWindowClosed\(\(\) => \{\s*setVisited\(true\)\s*onFunded\(\)/)
    expect(read('src/lib/wallet/engine.ts')).toMatch(/openTopUp: \(\) => appKit\.open\(\{ view: 'OnRampProviders' \}\)/)
  })

  it('the home page is held to the same size budget as a page that only reads', () => {
    const budgets = read('scripts/check-bundle-size.mjs')
    expect(budgets).not.toMatch(/'\/page':/)
    expect(budgets).toMatch(/DEFAULT_BUDGET_KB = 300\b/)
  })
})

describe('sendOnMainnet', () => {
  const CONFIG = { name: 'wagmi config' }
  const sendTransaction = vi.fn()
  const switchChain = vi.fn()
  const getAccount = vi.fn()
  const waitForTransactionReceipt = vi.fn()
  const transaction = { to: '0x1', value: BigInt(5) } as const

  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_REOWN_PROJECT_ID', 'test-project')
    for (const mock of [sendTransaction, switchChain, getAccount, waitForTransactionReceipt]) mock.mockReset()
    sendTransaction.mockResolvedValue('0xabc')
    getAccount.mockReturnValue({ address: '0x2', chainId: 1 })
    vi.doMock('@wagmi/core', () => ({ getAccount, sendTransaction, switchChain, waitForTransactionReceipt }))
    vi.doMock('@reown/appkit/networks', () => ({ mainnet: { id: 1 } }))
    vi.doMock('@reown/appkit-adapter-wagmi', () => ({
      WagmiAdapter: class {
        wagmiConfig = CONFIG
      },
    }))
    vi.doMock('@reown/appkit', () => ({
      createAppKit: () => ({
        getAccount: () => undefined,
        subscribeAccount: () => () => undefined,
        ready: async () => undefined,
        open: async () => undefined,
        getState: () => ({ open: false }),
        subscribeState: () => () => undefined,
      }),
    }))
  })

  it('sends from the connected account on mainnet and returns the hash', async () => {
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    expect(await sendOnMainnet(transaction)).toEqual({ transactionHash: '0xabc' })
    expect(switchChain).not.toHaveBeenCalled()
    expect(sendTransaction).toHaveBeenCalledWith(CONFIG, { ...transaction, chainId: 1 })
  })

  it('asks a wallet on another network to switch to Ethereum first', async () => {
    getAccount.mockReturnValue({ address: '0x2', chainId: 137 })
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await sendOnMainnet(transaction)
    expect(switchChain).toHaveBeenCalledWith(CONFIG, { chainId: 1 })
    expect(sendTransaction).toHaveBeenCalledTimes(1)
  })

  it('sends nothing when the switch is refused', async () => {
    getAccount.mockReturnValue({ address: '0x2', chainId: 137 })
    switchChain.mockRejectedValue(new Error('User rejected'))
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(transaction)).rejects.toThrow('User rejected')
    expect(sendTransaction).not.toHaveBeenCalled()
  })

  it('refuses with no connected account', async () => {
    getAccount.mockReturnValue({ address: undefined, chainId: undefined })
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(transaction)).rejects.toMatchObject({ name: 'WalletNotReadyError' })
    expect(sendTransaction).not.toHaveBeenCalled()
  })

  it('passes a refusal by the wallet on to the caller', async () => {
    sendTransaction.mockRejectedValue(new Error('insufficient funds'))
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(transaction)).rejects.toThrow('insufficient funds')
  })

  it('refuses, without loading the wallet library, when the site has no wallet project ID', async () => {
    vi.stubEnv('NEXT_PUBLIC_REOWN_PROJECT_ID', '')
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(transaction)).rejects.toMatchObject({ name: 'WalletUnavailableError' })
    expect(sendTransaction).not.toHaveBeenCalled()
  })

  it('reports whether a sent transaction succeeded', async () => {
    waitForTransactionReceipt.mockResolvedValue({ status: 'reverted', blockNumber: BigInt(1) })
    const { waitForMainnetReceipt } = await import('@/lib/sendOnMainnet')
    expect(await waitForMainnetReceipt('0xabc')).toEqual({ status: 'reverted' })
    expect(waitForTransactionReceipt).toHaveBeenCalledWith(CONFIG, { hash: '0xabc', chainId: 1 })
  })
})

describe('the wallet state the pages see', () => {
  it('is connected only with an address', async () => {
    const { walletStateFrom } = await import('@/lib/wallet/engine')
    expect(walletStateFrom({ isConnected: true, address: '0xA' }, true, false)).toEqual({ address: '0xA', status: 'connected' })
    expect(walletStateFrom({ isConnected: true }, true, false)).toEqual({ address: null, status: 'disconnected' })
    expect(walletStateFrom(undefined, true, false)).toEqual({ address: null, status: 'disconnected' })
  })

  it('shows an earlier connection as being restored until the library has finished starting', async () => {
    const { walletStateFrom } = await import('@/lib/wallet/engine')
    expect(walletStateFrom({ isConnected: false, status: 'disconnected' }, false, true).status).toBe('restoring')
    expect(walletStateFrom({ isConnected: false, status: 'disconnected' }, true, true).status).toBe('disconnected')
    // Nothing to restore: a first-time visitor is never told "reconnecting".
    expect(walletStateFrom({ isConnected: false, status: 'disconnected' }, false, false).status).toBe('disconnected')
    expect(walletStateFrom({ isConnected: false, status: 'reconnecting' }, true, false).status).toBe('restoring')
  })

  it('remembers a connection in this browser and forgets it on disconnect', async () => {
    const { CONNECTED_KEY, hasStoredWalletConnection, rememberWalletConnection } = await import('@/lib/walletSession')
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) }
    expect(hasStoredWalletConnection(storage)).toBe(false)
    rememberWalletConnection(storage, true)
    expect(values.get(CONNECTED_KEY)).toBe('1')
    expect(hasStoredWalletConnection(storage)).toBe(true)
    rememberWalletConnection(storage, false)
    expect(hasStoredWalletConnection(storage)).toBe(false)
    // Blocked storage never breaks the page.
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(hasStoredWalletConnection(blocked)).toBe(false)
    expect(() => rememberWalletConnection(blocked, true)).not.toThrow()
    expect(hasStoredWalletConnection(null)).toBe(false)
  })

  it('starts with no wallet and takes each change', async () => {
    vi.resetModules()
    const { getWalletState, setWalletState } = await import('@/lib/wallet/store')
    expect(getWalletState()).toEqual({ address: null, status: 'idle' })
    setWalletState({ address: '0xabc', status: 'connected' })
    expect(getWalletState()).toEqual({ address: '0xabc', status: 'connected' })
  })
})

describe('minting', () => {
  const hero = read('src/components/home/HeroSection.tsx')
  const mint = handler(hero, 'handleMintClick', '// Handle navigation to mysteries section')

  it('never sends a mint the wallet cannot pay for: it offers to add funds instead', () => {
    const check = mint.indexOf("funds.balanceWei < priceInWei * BigInt(userClaims.length)")
    expect(check).toBeGreaterThan(-1)
    expect(check).toBeLessThan(mint.indexOf('sendOnMainnet('))
    expect(mint.slice(check, mint.indexOf('sendOnMainnet('))).toMatch(/setShowTopUp\(true\)[\s\S]*?return/)
  })

  it('still mints when the balance could not be read', () => {
    // Only a balance that was read can stop a mint.
    expect(mint).toMatch(/if \(funds\.status === 'ready' && funds\.balanceWei </)
  })

  it('records the mint straight after it is sent, and reports nothing after that as "not charged"', () => {
    const sent = mint.indexOf('sendOnMainnet(')
    const recorded = mint.indexOf('recordMint(')
    expect(recorded).toBeGreaterThan(sent)
    const afterSend = mint.slice(recorded)
    expect(afterSend).not.toMatch(/Nothing was charged|could not prepare/)
    // Preparing and sending each have their own failure message.
    expect(mint.slice(0, sent)).toContain('We could not prepare the transaction')
    expect(mint.slice(sent, recorded)).toContain('The transaction was not sent. Nothing was charged.')
  })

  it('counts shipping into the total only for a destination the buyer chose', () => {
    expect(hero).toMatch(/shippingUsd: shipTo \? calculateShippingUSD\(shipTo, numToMint\) : null/)
    expect(hero).toMatch(/<option value="" className="text-black">Decide later<\/option>/)
    // The price of ETH is only fetched once there is shipping to convert.
    expect(hero).toMatch(/useEthPrice\(addingUp && shipTo !== null\)/)
    expect(hero).toMatch(/useWalletFunds\(account\?\.address \?\? null, addingUp\)/)
  })
})

describe('the shipping payment', () => {
  const page = read('src/app/success/page.tsx')
  const pay = handler(page, 'handlePay', '/* ------------------------- find a mint on-chain')

  it('offers to add funds when the wallet holds less than the payment', () => {
    const check = pay.indexOf('funds.balanceWei < amountWei')
    expect(check).toBeGreaterThan(-1)
    expect(check).toBeLessThan(pay.indexOf("fetch('/api/orders/check'"))
    expect(pay.slice(check, pay.indexOf("fetch('/api/orders/check'"))).toMatch(/setShowTopUp\(true\)\s*return/)
  })

  it('sends exactly the amount that was checked and shown', () => {
    expect(pay).toMatch(/const amountWei = parseEther\(totalCostETH\.toFixed\(6\)\)/)
    expect(pay).toMatch(/const transaction = \{ to: PAYMENT_ADDRESS as `0x\$\{string\}`, value: amountWei \}/)
  })

  it('stores the payment before anything else once it is sent, and never says "not charged" after that', () => {
    const sent = pay.indexOf('sendOnMainnet(')
    const stored = pay.indexOf('saveDraft(')
    expect(sent).toBeGreaterThan(pay.indexOf("fetch('/api/orders/check'"))
    expect(stored).toBeGreaterThan(sent)
    const afterStore = pay.slice(stored)
    expect(afterStore).not.toMatch(/not been charged|nothing was charged|not sent/i)
    expect(afterStore).toMatch(/await submitOrder\(paid, form, nfts\)/)
    // The code that follows the send is outside the block whose failure reads "not charged".
    expect(pay.slice(sent, stored)).toMatch(/We could not start the payment\. You have not been charged\.[\s\S]*?return\s*\}\s*\n/)
  })

  it('starts with the destination chosen before the mint unless an order was already begun', () => {
    expect(page).toMatch(/if \(!draft && shipTo\) setFormData\(previous => \(\{ \.\.\.previous, country: shipTo \}\)\)/)
  })
})

describe('the funds panel', () => {
  const panel = read('src/components/checkout/FundsPanel.tsx')

  it('does not load the wallet library', () => {
    expect(panel).not.toMatch(/from ['"](@reown|@wagmi|wagmi|viem|@\/lib\/wallet)/)
  })

  it('shows a shortfall only from a balance that was read', () => {
    expect(panel).toMatch(/const balance = funds\.status === 'ready' \? funds\.balanceWei : null/)
    expect(panel).toMatch(/const short = needed && balance !== null \? shortfallWei\(needed\.totalWei, balance\) : null/)
  })

  it('says when a number could not be read instead of showing one', () => {
    expect(panel).toContain('Price unavailable')
    expect(panel).toContain('We could not read your wallet balance.')
    expect(panel).toContain('no total is shown')
    // The mint price still shows when only the fee is unknown.
    expect(panel).toMatch(/formatWei\(needed \? needed\.mintWei : mintWei!\)/)
    expect(read('src/components/home/HeroSection.tsx')).toMatch(/mintWei=\{priceKnown \? priceInWei \* BigInt\(numToMint\) : null\}/)
  })
})
