// The batch admin page's server side: who may sign in, how a sign-in is
// remembered, and that every admin route refuses anyone else.
import { randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createThirdwebClient } from 'thirdweb'
import { privateKeyToAccount } from 'thirdweb/wallets'
import { buildClaimList, nfcIdToBytes32 } from '@/lib/batch/merkle'
import { columnsFor } from '@/lib/batch/rows'
import {
  CHALLENGE_SECONDS,
  SESSION_COOKIE,
  SESSION_SECONDS,
  adminConfigured,
  adminWallets,
  createChallenge,
  createSession,
  isLiveChallenge,
  readSession,
} from '@/lib/server/adminAuth'
import { decodeListMetadata, refreshClaimCache } from '@/lib/server/minterAdmin'
import { PinningError, pinJson } from '@/lib/server/pinning'
import { resetRateLimits } from '@/lib/server/rateLimit'

const client = createThirdwebClient({ clientId: 'test' })
const newAccount = () => privateKeyToAccount({ client, privateKey: `0x${randomBytes(32).toString('hex')}` })
const admin = newAccount()
const stranger = newAccount()

const SECRET = 'a-long-random-test-value-of-32-chars-or-more'
const HOST = 'cryptokaiju.io'
const ORIGIN = `https://${HOST}`
const PINNED = 'QmbCcMF4XL3vFTvDHRbNwcGGfjiGL59JBpzphmjokMqDMp'
const env = { ADMIN_WALLETS: admin.address, ADMIN_SESSION_SECRET: SECRET }

beforeEach(() => {
  resetRateLimits()
  vi.stubEnv('ADMIN_WALLETS', `${admin.address}, not-an-address`)
  vi.stubEnv('ADMIN_SESSION_SECRET', SECRET)
  vi.stubEnv('PINATA_JWT', 'test-pinata-key')
  vi.stubEnv('CLAIM_ADMIN_TOKEN', 'test-claim-token')
})

function request(path: string, init: { method?: string; body?: unknown; form?: FormData; cookie?: string; origin?: string | null } = {}) {
  const headers = new Headers({ host: HOST })
  if (init.origin !== null) headers.set('origin', init.origin ?? ORIGIN)
  if (init.cookie) headers.set('cookie', `${SESSION_COOKIE}=${init.cookie}`)
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
  })
}

const pinataAnswers = (hash = PINNED) =>
  vi.fn(async () => new Response(JSON.stringify({ IpfsHash: hash }), { status: 200, headers: { 'content-type': 'application/json' } }))

describe('the approved wallet list', () => {
  it('is read from the setting, ignoring anything that is not an address', () => {
    expect(adminWallets({ ADMIN_WALLETS: ` ${admin.address} ,0x1234; ${stranger.address.toUpperCase().replace('0X', '0x')}\nhello` })).toEqual([
      admin.address.toLowerCase(),
      stranger.address.toLowerCase(),
    ])
    expect(adminWallets({})).toEqual([])
  })

  it('keeps the page shut until there is a list and a long enough secret', () => {
    expect(adminConfigured(env)).toBe(true)
    expect(adminConfigured({ ...env, ADMIN_WALLETS: '' })).toBe(false)
    expect(adminConfigured({ ...env, ADMIN_SESSION_SECRET: 'short' })).toBe(false)
    expect(createChallenge(admin.address, HOST, Date.now(), { ADMIN_WALLETS: admin.address })).toBeNull()
    expect(createSession(admin.address, Date.now(), { ADMIN_WALLETS: admin.address })).toBeNull()
  })
})

describe('the message a wallet signs', () => {
  const now = 1_800_000_000_000
  const challenge = createChallenge(admin.address, HOST, now, env)!

  it('names the site and the wallet, and says it costs nothing', () => {
    expect(challenge.message).toContain(`${HOST} asks you to sign in`)
    expect(challenge.message).toContain(`Wallet: ${admin.address.toLowerCase()}`)
    expect(challenge.message).toMatch(/not a transaction/)
    expect(createChallenge(admin.address, HOST, now, env)!.message).not.toBe(challenge.message)
  })

  it('is accepted only unaltered, for that wallet and site, before it expires', () => {
    expect(isLiveChallenge(challenge, admin.address, HOST, now + 1000, env)).toBe(true)
    expect(isLiveChallenge(challenge, admin.address, HOST, now + CHALLENGE_SECONDS * 1000 + 1, env)).toBe(false)
    expect(isLiveChallenge(challenge, stranger.address, HOST, now, env)).toBe(false)
    expect(isLiveChallenge(challenge, admin.address, 'evil.example', now, env)).toBe(false)
    expect(isLiveChallenge({ ...challenge, message: challenge.message.replace(admin.address.toLowerCase(), stranger.address.toLowerCase()) }, stranger.address, HOST, now, env)).toBe(false)
    expect(isLiveChallenge({ ...challenge, token: `${now + 10 ** 9}.${challenge.token.split('.')[1]}` }, admin.address, HOST, now, env)).toBe(false)
    expect(isLiveChallenge(challenge, admin.address, HOST, now, { ...env, ADMIN_SESSION_SECRET: `${SECRET}-other` })).toBe(false)
  })
})

describe('a sign-in', () => {
  const now = 1_800_000_000_000

  it('is given only to an approved wallet', () => {
    expect(createSession(stranger.address, now, env)).toBeNull()
    expect(readSession(createSession(admin.address, now, env)!, now, env)).toEqual({ address: admin.address.toLowerCase() })
  })

  it('ends when it expires, is altered, or the wallet is taken off the list', () => {
    const session = createSession(admin.address, now, env)!
    expect(readSession(session, now + SESSION_SECONDS * 1000 + 1000, env)).toBeNull()
    expect(readSession(session.replace(/.$/, session.endsWith('A') ? 'B' : 'A'), now, env)).toBeNull()
    expect(readSession(undefined, now, env)).toBeNull()
    expect(readSession('nonsense', now, env)).toBeNull()
    expect(readSession(session, now, { ...env, ADMIN_WALLETS: stranger.address })).toBeNull()
    // A cookie made for another wallet cannot be relabelled.
    const forged = Buffer.from(JSON.stringify({ a: stranger.address.toLowerCase(), e: now / 1000 + 60 })).toString('base64url')
    expect(readSession(`${forged}.${session.split('.')[1]}`, now, { ...env, ADMIN_WALLETS: `${admin.address},${stranger.address}` })).toBeNull()
  })
})

describe('the sign-in route', () => {
  async function signIn(account: typeof admin, signer = account) {
    const { POST } = await import('@/app/api/admin/session/route')
    const challenge = (await (await POST(request('/api/admin/session/', { method: 'POST', body: { action: 'challenge', address: account.address } }))).json()) as { message: string; token: string }
    const signature = await signer.signMessage({ message: challenge.message })
    return POST(request('/api/admin/session/', { method: 'POST', body: { action: 'login', address: account.address, ...challenge, signature } }))
  }

  it('signs in an approved wallet that signed the message, with a cookie scripts cannot read', async () => {
    const response = await signIn(admin)
    expect(response.status).toBe(200)
    const cookie = response.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=`))
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=strict/i)

    const value = cookie.split(';')[0].split('=')[1]
    const { GET } = await import('@/app/api/admin/session/route')
    expect(await (await GET(request('/api/admin/session/', { cookie: value }))).json()).toMatchObject({ signedIn: true, address: admin.address.toLowerCase() })
    expect(await (await GET(request('/api/admin/session/'))).json()).toMatchObject({ signedIn: false, address: null })
  })

  it('refuses a wallet that is not on the list, with the same answer as a bad signature', async () => {
    const notListed = await signIn(stranger)
    const wrongSigner = await signIn(admin, stranger)
    expect(notListed.status).toBe(401)
    expect(wrongSigner.status).toBe(401)
    expect(await notListed.json()).toEqual(await wrongSigner.json())
    expect(notListed.headers.get('set-cookie')).toBeNull()
    expect(wrongSigner.headers.get('set-cookie')).toBeNull()
  })

  it('refuses requests from other sites, and stays shut when not set up', async () => {
    const { POST, DELETE } = await import('@/app/api/admin/session/route')
    const body = { action: 'challenge', address: admin.address }
    expect((await POST(request('/api/admin/session/', { method: 'POST', body, origin: 'https://evil.example' }))).status).toBe(403)
    expect((await POST(request('/api/admin/session/', { method: 'POST', body, origin: null }))).status).toBe(403)
    expect((await DELETE(request('/api/admin/session/', { method: 'DELETE', origin: 'https://evil.example' }))).status).toBe(403)
    vi.stubEnv('ADMIN_WALLETS', '')
    expect((await POST(request('/api/admin/session/', { method: 'POST', body }))).status).toBe(503)
  })

  it('limits how often sign-in can be tried', async () => {
    const { POST } = await import('@/app/api/admin/session/route')
    const attempt = () => POST(request('/api/admin/session/', { method: 'POST', body: { action: 'login', address: admin.address, message: 'x', token: 'y', signature: '0x00' } }))
    const statuses = []
    for (let i = 0; i < 12; i++) statuses.push((await attempt()).status)
    expect(statuses.slice(0, 10).every(status => status === 401)).toBe(true)
    expect(statuses.slice(10)).toEqual([429, 429])
  })
})

describe('every admin route refuses a visitor who is not signed in', () => {
  const body = { kind: 'list', batchKind: 'open', list: {} }

  it.each([
    ['pin', () => import('@/app/api/admin/pin/route').then(route => route.POST(request('/api/admin/pin/', { method: 'POST', body })))],
    ['image', () => import('@/app/api/admin/image/route').then(route => route.POST(request('/api/admin/image/', { method: 'POST', form: new FormData() })))],
    ['contract state', () => import('@/app/api/admin/minter/route').then(route => route.GET(request('/api/admin/minter/')))],
    ['claim service', () => import('@/app/api/admin/minter/route').then(route => route.POST(request('/api/admin/minter/', { method: 'POST', body: { action: 'refresh' } })))],
  ])('%s', async (_name, call) => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    expect((await call()).status).toBe(401)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a signed-in request from another site is refused too', async () => {
    const { POST } = await import('@/app/api/admin/pin/route')
    const cookie = createSession(admin.address)!
    expect((await POST(request('/api/admin/pin/', { method: 'POST', body, cookie, origin: 'https://evil.example' }))).status).toBe(403)
  })
})

describe('publishing', () => {
  const row = Object.fromEntries(columnsFor('open').map(column => [column, column]))
  Object.assign(row, { dob: '2025-01-01', nfcid: '045D11BA4E6E80', imageIPFSHash: 'yuki.png' })
  const post = async (body: unknown) => {
    const { POST } = await import('@/app/api/admin/pin/route')
    return POST(request('/api/admin/pin/', { method: 'POST', body, cookie: createSession(admin.address)! }))
  }

  it('writes the metadata on the server from a checked row, and pins it with the site key', async () => {
    const pinata = pinataAnswers()
    vi.stubGlobal('fetch', pinata)
    const response = await post({ kind: 'metadata', batchKind: 'open', row, imageHash: PINNED })
    expect(await response.json()).toEqual({ hash: PINNED })

    const [url, init] = pinata.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.pinata.cloud/pinning/pinFileToIPFS')
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-pinata-key')
    const form = init.body as FormData
    expect(JSON.parse(form.get('pinataOptions') as string)).toEqual({ cidVersion: 0 })
    const metadata = JSON.parse(await (form.get('file') as File).text())
    expect(metadata).toMatchObject({ name: 'name', image: `https://gateway.pinata.cloud/ipfs/${PINNED}`, external_uri: 'https://cryptokaiju.io' })
    expect(metadata.attributes).toContainEqual({ trait_type: 'nfc', value: '045D11BA4E6E80' })
  })

  it('pins nothing for a row that does not pass the checks', async () => {
    const pinata = pinataAnswers()
    vi.stubGlobal('fetch', pinata)
    expect((await post({ kind: 'metadata', batchKind: 'open', row: { ...row, nfcid: 'nope' }, imageHash: PINNED })).status).toBe(400)
    expect((await post({ kind: 'metadata', batchKind: 'open', row, imageHash: 'not-an-address' })).status).toBe(400)
    expect((await post({ kind: 'metadata', batchKind: 'gated', row, imageHash: PINNED })).status).toBe(400)
    expect(pinata).not.toHaveBeenCalled()
  })

  it('pins a list only when it proves against its own root', async () => {
    const pinata = pinataAnswers()
    vi.stubGlobal('fetch', pinata)
    const list = buildClaimList('open', [
      { nfcId: nfcIdToBytes32('045D11BA4E6E80'), tokenUri: PINNED, birthday: 1735689600 },
      { nfcId: nfcIdToBytes32('04000000000001'), tokenUri: PINNED, birthday: 1735689600 },
    ])
    const tampered = JSON.parse(JSON.stringify(list))
    tampered.claims['1'].tokenUri = 'QmSomethingElse'
    expect((await post({ kind: 'list', batchKind: 'open', list: tampered })).status).toBe(400)
    expect((await post({ kind: 'list', batchKind: 'gated', list })).status).toBe(400)
    expect(pinata).not.toHaveBeenCalled()

    const response = await post({ kind: 'list', batchKind: 'open', list })
    expect(await response.json()).toEqual({ hash: PINNED, root: list.root, count: 2 })
    const form = (pinata.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData
    expect(await (form.get('file') as File).text()).toBe(JSON.stringify(list))
  })

  it('says so when pinning is not set up or Pinata refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 401 })))
    expect((await post({ kind: 'metadata', batchKind: 'open', row, imageHash: PINNED })).status).toBe(502)
    vi.stubEnv('PINATA_JWT', '')
    expect((await post({ kind: 'metadata', batchKind: 'open', row, imageHash: PINNED })).status).toBe(503)
  })

  it('accepts only an address in the form the contract takes', async () => {
    const v1 = 'bafkreiexvhs5ph7htdlxnkffktmvyqghqqcofio3vnbeo3pmlcnmhevtjm'
    await expect(pinJson({}, 'x.json', pinataAnswers(v1) as unknown as typeof fetch, { PINATA_JWT: 'k' })).rejects.toBeInstanceOf(PinningError)
    await expect(pinJson({}, 'x.json', pinataAnswers() as unknown as typeof fetch, {})).rejects.toBeInstanceOf(PinningError)
    await expect(pinJson({}, 'x.json', pinataAnswers() as unknown as typeof fetch, { PINATA_JWT: 'k' })).resolves.toBe(PINNED)
  })

  it('waits and tries again when Pinata says it is busy, then gives up', async () => {
    const answers = [429, 429, 200]
    const busyThenFine = vi.fn(async () => {
      const status = answers.shift() ?? 429
      return new Response(JSON.stringify(status === 200 ? { IpfsHash: PINNED } : {}), { status })
    })
    await expect(pinJson({}, 'x.json', busyThenFine as unknown as typeof fetch, { PINATA_JWT: 'k' }, [0, 0])).resolves.toBe(PINNED)
    expect(busyThenFine).toHaveBeenCalledTimes(3)
    await expect(pinJson({}, 'x.json', busyThenFine as unknown as typeof fetch, { PINATA_JWT: 'k' }, [0, 0])).rejects.toMatchObject({ status: 429 })
    expect(busyThenFine).toHaveBeenCalledTimes(6)
  })

  it('takes images of the listed kinds, up to 4 MB', async () => {
    const pinata = pinataAnswers()
    vi.stubGlobal('fetch', pinata)
    const { POST } = await import('@/app/api/admin/image/route')
    const upload = (file: File) => {
      const form = new FormData()
      form.append('file', file, file.name)
      return POST(request('/api/admin/image/', { method: 'POST', form, cookie: createSession(admin.address)! }))
    }
    expect((await upload(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).status).toBe(400)
    expect((await upload(new File(['x'], 'a.png', { type: 'text/html' }))).status).toBe(400)
    expect((await upload(new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))).status).toBe(413)
    expect(pinata).not.toHaveBeenCalled()
    expect(await (await upload(new File(['png-bytes'], 'yuki.png', { type: 'image/png' }))).json()).toEqual({ name: 'yuki.png', hash: PINNED })
  })
})

describe('the contract and the claim service', () => {
  it('reads a list setting as the contract returns it', () => {
    // gatedMerkleTreeMetadata() as answered by the live contract.
    const answer =
      '0x6ebc8d964455aeb421c008499d2d46197e2b4ebbd53e8abf296edb8619954d26' +
      '0000000000000000000000000000000000000000000000000000000000000040' +
      '000000000000000000000000000000000000000000000000000000000000002e' +
      '516d553961794368446541774c51774c6f48464e6866504d6a32455a7a573143725a4e5573516f686d7266775072000000000000000000000000000000000000'
    expect(decodeListMetadata(answer)).toEqual({
      root: '0x6ebc8d964455aeb421c008499d2d46197e2b4ebbd53e8abf296edb8619954d26',
      hash: 'QmU9ayChDeAwLQwLoHFNhfPMj2EZzW1CrZNUsQohmrfwPr',
    })
    expect(decodeListMetadata(null)).toBeNull()
    expect(decodeListMetadata('0x1234')).toBeNull()
  })

  it('asks the claim service to load the list with its admin token, which only the server holds', async () => {
    const service = vi.fn(async () => new Response(JSON.stringify({ result: 'Done' }), { status: 200 }))
    const answer = await refreshClaimCache(service as unknown as typeof fetch, { CLAIM_ADMIN_TOKEN: 'test-claim-token' })
    expect(answer).toEqual({ ok: true, status: 200, body: { result: 'Done' } })
    const [url, init] = service.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/cache$/)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-claim-token')
    expect(await refreshClaimCache(service as unknown as typeof fetch, {})).toBeNull()
  })

  it('reports the service as unreachable instead of failing', async () => {
    const down = vi.fn(async () => {
      throw new Error('network')
    })
    expect(await refreshClaimCache(down as unknown as typeof fetch, { CLAIM_ADMIN_TOKEN: 't' })).toEqual({ ok: false, status: 0, body: null })
  })
})
