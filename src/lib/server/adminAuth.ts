// src/lib/server/adminAuth.ts
// Who may use the batch admin page, and how the site remembers that they
// signed in. Server only.
//
// - The approved wallets are listed in ADMIN_WALLETS (site settings). Nothing
//   in the browser or the repository decides who is approved.
// - Signing in means signing a short message with one of those wallets. The
//   message is issued here, expires in a few minutes, and cannot be altered.
// - A signed-in browser holds a cookie this server signed. The approved list
//   is read again on every request, so removing a wallet locks it out at once.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

type Env = Record<string, string | undefined>

export const SESSION_COOKIE = 'ck_admin'
export const SESSION_SECONDS = 12 * 60 * 60
export const CHALLENGE_SECONDS = 5 * 60

const ADDRESS = /^0x[0-9a-f]{40}$/

/** The approved wallets, lower case. Anything in the setting that is not an address is ignored. */
export function adminWallets(env: Env = process.env): string[] {
  return (env.ADMIN_WALLETS ?? '')
    .split(/[\s,;]+/)
    .map(entry => entry.trim().toLowerCase())
    .filter(entry => ADDRESS.test(entry))
}

function sessionSecret(env: Env): string | null {
  const secret = (env.ADMIN_SESSION_SECRET ?? '').trim()
  return secret.length >= 32 ? secret : null
}

/** False until both settings exist; the admin page then stays shut for everyone. */
export function adminConfigured(env: Env = process.env): boolean {
  return adminWallets(env).length > 0 && sessionSecret(env) !== null
}

export function isAdminWallet(address: string, env: Env = process.env): boolean {
  return adminWallets(env).includes(address.trim().toLowerCase())
}

const mac = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('base64url')

function sameText(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)]
  return left.length === right.length && timingSafeEqual(left, right)
}

export interface Challenge {
  /** What the wallet is asked to sign. */
  message: string
  /** Proof that this server wrote the message, and until when it is good. */
  token: string
}

/** A message for this wallet to sign. Null when the admin page is not set up or the address is malformed. */
export function createChallenge(address: string, host: string, now = Date.now(), env: Env = process.env): Challenge | null {
  const secret = sessionSecret(env)
  const wallet = address.trim().toLowerCase()
  if (!secret || !ADDRESS.test(wallet)) return null
  const expires = now + CHALLENGE_SECONDS * 1000
  const message = [
    `${host} asks you to sign in to the CryptoKaiju batch admin page.`,
    '',
    `Wallet: ${wallet}`,
    `Nonce: ${randomBytes(16).toString('hex')}`,
    `Expires: ${new Date(expires).toISOString()}`,
    '',
    'Signing this proves you hold this wallet. It is not a transaction and costs nothing.',
  ].join('\n')
  return { message, token: `${expires}.${mac(secret, `challenge\n${expires}\n${message}`)}` }
}

/** True when the message is one this server issued for this wallet and this site, and has not expired. */
export function isLiveChallenge(
  challenge: Challenge,
  address: string,
  host: string,
  now = Date.now(),
  env: Env = process.env
): boolean {
  const secret = sessionSecret(env)
  if (!secret) return false
  const [expiresText, signature] = challenge.token.split('.')
  const expires = Number(expiresText)
  if (!signature || !Number.isFinite(expires) || expires <= now) return false
  if (!sameText(signature, mac(secret, `challenge\n${expires}\n${challenge.message}`))) return false
  const lines = challenge.message.split('\n')
  return lines[0].startsWith(`${host} asks`) && lines.includes(`Wallet: ${address.trim().toLowerCase()}`)
}

/** The cookie value for a wallet that has just signed in. Null when it is not approved. */
export function createSession(address: string, now = Date.now(), env: Env = process.env): string | null {
  const secret = sessionSecret(env)
  const wallet = address.trim().toLowerCase()
  if (!secret || !isAdminWallet(wallet, env)) return null
  const payload = Buffer.from(JSON.stringify({ a: wallet, e: Math.floor(now / 1000) + SESSION_SECONDS })).toString('base64url')
  return `${payload}.${mac(secret, `session\n${payload}`)}`
}

/** The signed-in wallet, or null: no cookie, altered, expired, or no longer on the approved list. */
export function readSession(value: string | undefined, now = Date.now(), env: Env = process.env): { address: string } | null {
  const secret = sessionSecret(env)
  if (!secret || !value) return null
  const [payload, signature] = value.split('.')
  if (!payload || !signature || !sameText(signature, mac(secret, `session\n${payload}`))) return null
  try {
    const { a, e } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { a?: unknown; e?: unknown }
    if (typeof a !== 'string' || typeof e !== 'number' || e * 1000 <= now) return null
    return isAdminWallet(a, env) ? { address: a } : null
  } catch {
    return null
  }
}
