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

describe('the wallet list', () => {
  it('offers sign-in without a wallet first, then wallet apps', async () => {
    const { SIGN_IN_METHODS, WALLET_APP_IDS, WALLETS } = await import('@/lib/wallets')
    expect(WALLETS[0].id).toBe('inApp')
    expect(WALLETS.slice(1).map(wallet => wallet.id)).toEqual([...WALLET_APP_IDS])
    expect(SIGN_IN_METHODS.slice(0, 2)).toEqual(['email', 'google'])
    expect(WALLET_APP_IDS).toContain('io.metamask')
    expect(WALLET_APP_IDS).toContain('walletConnect')
  })

  it('keeps every sign-in the wallet library offered by default, so no existing wallet is locked out', async () => {
    const { SIGN_IN_METHODS } = await import('@/lib/wallets')
    // thirdweb's default list before this site set its own.
    for (const method of ['email', 'phone', 'google', 'apple', 'facebook', 'passkey']) {
      expect(SIGN_IN_METHODS).toContain(method)
    }
  })

  it('is what the connect window and the top-up window are given', () => {
    expect(read('src/components/shared/SharedConnectButton.tsx')).toMatch(/\bwallets: WALLETS\b/)
    expect(read('src/components/checkout/TopUpDialog.tsx')).toMatch(/connectOptions=\{\{ wallets: WALLETS, appMetadata: APP_METADATA \}\}/)
    // Nowhere else builds its own list.
    expect(using(/\b(createWallet|inAppWallet)\(/)).toEqual(['src/lib/wallets.ts'])
  })
})

describe('the payment window stays out of the pages that do not open it', () => {
  it('no page uses the send hook or a component that bundles the payment window', () => {
    expect(using(/\b(useSendTransaction|useSendBatchTransaction|TransactionButton|TransactionWidget|CheckoutWidget|PayEmbed)\b/)).toEqual([])
  })

  it('the purchase component is in one file, loaded only when someone opens it', () => {
    expect(using(/\bBuyWidget\b/)).toEqual(['src/components/checkout/TopUpDialog.tsx'])
    const importers = using(/(from |import\()'@\/components\/checkout\/TopUpDialog'/)
    expect(importers).toEqual(['src/app/success/page.tsx', 'src/components/home/HeroSection.tsx'])
    for (const path of importers) {
      const text = read(path)
      expect(text, path).toMatch(/dynamic\(\(\) => import\('@\/components\/checkout\/TopUpDialog'\), \{ ssr: false \}\)/)
      expect(text, path).not.toMatch(/^import [^\n]*TopUpDialog/m)
      expect(text, path).toMatch(/\{showTopUp && \(\s*<TopUpDialog/)
    }
  })

  it('the top-up buys ETH on mainnet for the connected wallet, by card or crypto', () => {
    const dialog = read('src/components/checkout/TopUpDialog.tsx')
    expect(dialog).toMatch(/chain=\{ethereum\}/)
    expect(dialog).toMatch(/paymentMethods=\{\['card', 'crypto'\]\}/)
    expect(dialog).toMatch(/tokenEditable=\{false\}/)
    // The ETH goes to the buyer: no other receiver and no other token is set.
    expect(dialog).not.toMatch(/receiverAddress|tokenAddress/)
  })

  it('the home page is held to the same size budget as a page that only reads', () => {
    const budgets = read('scripts/check-bundle-size.mjs')
    expect(budgets).not.toMatch(/'\/page':/)
    expect(budgets).toMatch(/DEFAULT_BUDGET_KB = 300\b/)
  })
})

describe('sendOnMainnet', () => {
  const sendTransaction = vi.fn()
  beforeEach(() => {
    vi.resetModules()
    sendTransaction.mockReset()
    sendTransaction.mockResolvedValue({ transactionHash: '0xabc' })
    vi.doMock('thirdweb', () => ({ sendTransaction }))
  })
  const transaction = { to: '0x1' } as never
  const account = { address: '0x2' }
  const walletOn = (chainId: number | undefined, withAccount = true) => {
    const state = { chainId }
    return {
      switched: [] as number[],
      getChain: () => (state.chainId === undefined ? undefined : { id: state.chainId }),
      getAccount: () => (withAccount ? account : undefined),
      async switchChain(this: { switched: number[] }, chain: { id: number }) {
        this.switched.push(chain.id)
        state.chainId = chain.id
      },
    }
  }

  it('sends from the connected account and returns the hash', async () => {
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    const wallet = walletOn(1)
    expect(await sendOnMainnet(wallet as never, transaction)).toEqual({ transactionHash: '0xabc' })
    expect(wallet.switched).toEqual([])
    expect(sendTransaction).toHaveBeenCalledWith({ account, transaction })
  })

  it('asks a wallet on another network to switch to Ethereum first', async () => {
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    const wallet = walletOn(137)
    await sendOnMainnet(wallet as never, transaction)
    expect(wallet.switched).toEqual([1])
    expect(sendTransaction).toHaveBeenCalledTimes(1)
  })

  it('sends nothing when the switch is refused', async () => {
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    const wallet = { ...walletOn(137), switchChain: async () => { throw new Error('User rejected') } }
    await expect(sendOnMainnet(wallet as never, transaction)).rejects.toThrow('User rejected')
    expect(sendTransaction).not.toHaveBeenCalled()
  })

  it.each([
    ['no wallet', undefined],
    ['a wallet with no account', walletOn(1, false)],
  ])('refuses with %s', async (_name, wallet) => {
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(wallet as never, transaction)).rejects.toMatchObject({ name: 'WalletNotReadyError' })
    expect(sendTransaction).not.toHaveBeenCalled()
  })

  it('passes a refusal by the wallet on to the caller', async () => {
    sendTransaction.mockRejectedValue(new Error('insufficient funds'))
    const { sendOnMainnet } = await import('@/lib/sendOnMainnet')
    await expect(sendOnMainnet(walletOn(1) as never, transaction)).rejects.toThrow('insufficient funds')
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
    expect(pay).toMatch(/const amountWei = toWei\(totalCostETH\.toFixed\(6\)\)/)
    expect(pay).toMatch(/value: amountWei,/)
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
    expect(panel).not.toMatch(/from ['"]thirdweb/)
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
