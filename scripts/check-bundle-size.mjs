#!/usr/bin/env node
// Fails when a page's JavaScript grows past its budget. Run after `next build`.
//
// For each page this adds up the gzip size of every script the page loads
// first (its own and the ones shared with other pages). The wallet interface
// is the bulk of the site's JavaScript; it belongs on the pages about the
// visitor's wallet and nowhere else, and these budgets are what keeps it there.
//
// `next build` writes one "client reference manifest" per page. It lists the
// script files of each component the page can show, ending with the file of
// the entry the component belongs to (the root layout, the page itself, an
// error screen...). Counted here: the scripts every page starts with, the
// root layout's, and the page's own.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import vm from 'node:vm'

const KB = 1024
const BUDGETS_KB = {
  // Pages about the visitor's wallet: they carry the wallet interface, which
  // is about 430 KB by itself in the wallet library's current release.
  // Measured on Next.js 16: 686 KB each.
  '/my-kaiju/page': 700,
  '/success/page': 700,
}
// Every other page: reading and browsing. That includes the home page: it
// sends the mint transaction directly, and the wallet library's payment
// window (about 400 KB) loads only when someone opens "Add funds".
// Measured on Next.js 16: home 287 KB, the rest 225 to 253 KB.
const DEFAULT_BUDGET_KB = 300

const dir = path.join(process.cwd(), '.next')
const appDir = path.join(dir, 'server', 'app')
const buildManifestPath = path.join(dir, 'build-manifest.json')
if (!existsSync(buildManifestPath) || !existsSync(appDir)) {
  console.error('No build found. Run `npm run build` first.')
  process.exit(2)
}

// Scripts every page loads.
const shared = JSON.parse(readFileSync(buildManifestPath, 'utf8')).rootMainFiles ?? []

/** Every page's manifest: { '/my-kaiju/page': { clientModules: { ... } }, ... } */
function readPageManifests() {
  const manifests = {}
  for (const entry of readdirSync(appDir, { recursive: true })) {
    if (path.basename(entry) !== 'page_client-reference-manifest.js') continue
    // The file assigns its page's entry to globalThis.__RSC_MANIFEST. It is
    // run on its own, with nothing of this process in reach.
    const sandbox = {}
    vm.runInNewContext(readFileSync(path.join(appDir, entry), 'utf8'), sandbox)
    Object.assign(manifests, sandbox.__RSC_MANIFEST)
  }
  return manifests
}

const sizes = new Map()
const gzipSize = file => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(path.join(dir, file))).length)
  return sizes.get(file)
}

const ROOT_LAYOUT = /^static\/chunks\/app\/layout-[^/]+\.js$/
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const rows = []
for (const [route, manifest] of Object.entries(readPageManifests())) {
  // '/my-kaiju/page' -> static/chunks/app/my-kaiju/page-<hash>.js
  const ownPage = new RegExp(`^static/chunks/app${escapeRegExp(route)}-[^/]+\\.js$`)
  const scripts = new Set(shared)
  for (const clientModule of Object.values(manifest.clientModules ?? {})) {
    // `chunks` alternates chunk id and file name; names are URL-encoded.
    const files = (clientModule.chunks ?? [])
      .filter(item => typeof item === 'string' && item.endsWith('.js'))
      .map(decodeURIComponent)
    if (files.some(file => ROOT_LAYOUT.test(file) || ownPage.test(file))) files.forEach(file => scripts.add(file))
  }
  const total = [...scripts].reduce((sum, file) => sum + gzipSize(file), 0)
  const budget = BUDGETS_KB[route] ?? DEFAULT_BUDGET_KB
  rows.push({ route: route.replace(/\/page$/, '') || '/', kb: total / KB, budget })
}

if (rows.length === 0) {
  console.error('No pages found in the build output; the size check cannot run.')
  process.exit(2)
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
