#!/usr/bin/env node
// Fails when a page's JavaScript grows past its budget. Run after `next build`.
//
// For each page this adds up the gzip size of every script the page loads
// first (its own and the ones shared with other pages), which is what
// `next build` prints as "First Load JS". The wallet interface is the bulk of
// the site's JavaScript; it belongs on the pages about the visitor's wallet
// and nowhere else, and these budgets are what keeps it there.
import { readFileSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'

const KB = 1024
const BUDGETS_KB = {
  // Pages about the visitor's wallet: they carry the wallet interface, which
  // is about 430 KB by itself in the wallet library's current release.
  '/my-kaiju/page': 700,
  '/success/page': 700,
}
// Every other page: reading and browsing. That includes the home page: it
// sends the mint transaction directly, and the wallet library's payment
// window (about 400 KB) loads only when someone opens "Add funds".
const DEFAULT_BUDGET_KB = 300

const dir = path.join(process.cwd(), '.next')
const manifestPath = path.join(dir, 'app-build-manifest.json')
if (!existsSync(manifestPath)) {
  console.error('No build found. Run `npm run build` first.')
  process.exit(2)
}

const pages = JSON.parse(readFileSync(manifestPath, 'utf8')).pages
const sizes = new Map()
const gzipSize = file => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(path.join(dir, file))).length)
  return sizes.get(file)
}

const rows = []
for (const [route, files] of Object.entries(pages)) {
  if (!route.endsWith('/page')) continue
  const scripts = new Set([...(pages['/layout'] ?? []), ...files].filter(file => file.endsWith('.js')))
  const total = [...scripts].reduce((sum, file) => sum + gzipSize(file), 0)
  const budget = BUDGETS_KB[route] ?? DEFAULT_BUDGET_KB
  rows.push({ route: route.replace(/\/page$/, '') || '/', kb: total / KB, budget })
}

rows.sort((a, b) => a.route.localeCompare(b.route))
let failed = false
for (const row of rows) {
  const over = row.kb > row.budget
  failed ||= over
  console.log(`${over ? 'OVER ' : 'ok   '} ${row.route.padEnd(24)} ${row.kb.toFixed(0).padStart(5)} KB  (budget ${row.budget} KB)`)
}

if (failed) {
  console.error('\nA page is over its JavaScript budget. Look for a large import that reached a page which does not need it.')
  process.exit(1)
}
