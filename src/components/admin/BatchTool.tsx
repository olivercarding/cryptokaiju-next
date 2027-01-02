// src/components/admin/BatchTool.tsx
'use client'

// The batch admin tool, shown only after an approved wallet has signed in.
// It follows the order a release is set up in:
//   1. choose open or gated   2. check the spreadsheet   3. upload images
//   4. publish the metadata and the list   5. update the mint contract
//   6. load the new list into the claim service (open releases)
//
// Publishing goes through this site's admin routes, which check the sign-in
// again. The contract is changed only by transactions the owner approves in
// their own wallet; this page just prepares them.
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getContract, prepareContractCall, waitForReceipt } from 'thirdweb'
import { ethereum } from 'thirdweb/chains'
import { useActiveAccount, useActiveWallet } from 'thirdweb/react'
import { toEther, toWei } from 'thirdweb/utils'
import { CsvError, parseCsv } from '@/lib/batch/csv'
import { buildClaimList, type BatchKind, type ClaimList } from '@/lib/batch/merkle'
import {
  GATED_COLUMN,
  claimInputFor,
  columnsFor,
  imageFilesNeeded,
  imageHashFor,
  readBatch,
  type BatchRow,
  type RowProblem,
} from '@/lib/batch/rows'
import { sendOnMainnet, type SendableTransaction } from '@/lib/sendOnMainnet'
import { MERKLE_MINTER_ABI, MERKLE_MINTER_ADDRESS, thirdwebClient } from '@/lib/thirdweb'

const SharedConnectButton = dynamic(() => import('@/components/shared/SharedConnectButton'), { ssr: false })

/* ------------------------------- data shapes ------------------------------ */

interface ListOnContract {
  root: string
  hash: string
}
interface ContractState {
  address: string
  paused: boolean
  owner: string | null
  openPriceWei: string
  gatedPriceWei: string
  open: ListOnContract
  gated: ListOnContract
}
interface ServiceAnswer {
  ok: boolean
  status: number
  body: Record<string, unknown> | null
}
interface MinterAnswer {
  contract: ContractState | null
  service: ServiceAnswer | null
  canRefresh: boolean
}
interface Published {
  kind: BatchKind
  root: string
  hash: string
  count: number
  list: ClaimList
}
type Notice = { tone: 'info' | 'good' | 'bad'; text: string } | null

class SignedOutError extends Error {}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: 'same-origin', ...init })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (response.status === 401) throw new SignedOutError(data?.error ?? 'Sign in again.')
  if (!response.ok || !data) throw new Error(data?.error ?? `The request failed (${response.status}).`)
  return data
}

const postJson = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const message = (reason: unknown) => (reason instanceof Error && reason.message ? reason.message : 'Something went wrong.')

/** The spreadsheet cells of a row, under the column names the server expects. */
function cellsOf(row: BatchRow): Record<string, string> {
  return {
    name: row.name,
    description: row.description,
    dob: row.dob,
    colour: row.colour,
    gender: row.gender,
    class: row.class,
    skill: row.skill,
    mouth: row.mouth,
    eye: row.eye,
    accessory: row.accessory,
    batch: row.batch,
    nfcid: row.nfcId,
    imageIPFSHash: row.image,
    background: row.background,
    backgroundPattern: row.backgroundPattern,
    ...(row.recipient ? { [GATED_COLUMN]: row.recipient } : {}),
  }
}

function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const short = (value: string) => (value.length > 20 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value)
const ethOf = (wei: string) => {
  try {
    return toEther(BigInt(wei))
  } catch {
    return '?'
  }
}

/* --------------------------------- pieces --------------------------------- */

const card = 'rounded-2xl border border-gray-200 bg-white p-6'
const h2 = 'mb-1 text-xl font-bold text-kaiju-navy'
const lead = 'mb-4 text-gray-700'
const primary = 'rounded-xl bg-kaiju-navy px-5 py-3 font-semibold text-white disabled:opacity-50'
const secondary = 'rounded-xl border border-kaiju-navy px-4 py-2 font-semibold text-kaiju-navy disabled:opacity-50'
const code = 'break-all rounded bg-gray-100 px-2 py-1 font-mono text-sm text-kaiju-navy'

function NoticeLine({ notice }: { notice: Notice }) {
  const tone = notice?.tone === 'bad' ? 'text-red-700' : notice?.tone === 'good' ? 'text-green-800' : 'text-gray-700'
  return (
    <p role="status" aria-live="polite" className={`mt-3 min-h-6 ${tone}`}>
      {notice?.text}
    </p>
  )
}

/* ---------------------------------- tool ---------------------------------- */

export default function BatchTool({ signedInAs }: { signedInAs: string }) {
  const router = useRouter()
  const account = useActiveAccount()
  const wallet = useActiveWallet()

  const [kind, setKind] = useState<BatchKind>('open')
  const [fileName, setFileName] = useState<string | null>(null)
  const [csvText, setCsvText] = useState<string | null>(null)
  const [uploads, setUploads] = useState<Record<string, string>>({})
  const [imageNotice, setImageNotice] = useState<Notice>(null)
  const [publishNotice, setPublishNotice] = useState<Notice>(null)
  const [published, setPublished] = useState<Published | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [minter, setMinter] = useState<MinterAnswer | null>(null)
  const [contractNotice, setContractNotice] = useState<Notice>(null)
  const [price, setPrice] = useState('')
  const [serviceNotice, setServiceNotice] = useState<Notice>(null)
  // Metadata already published in this visit, so a retry does not publish it twice.
  const metadataDone = useRef(new Map<string, string>())

  const fail = useCallback(
    (reason: unknown, show: (notice: Notice) => void) => {
      if (reason instanceof SignedOutError) {
        show({ tone: 'bad', text: 'Your sign-in has ended. Sign in again to continue.' })
        router.refresh()
      } else {
        show({ tone: 'bad', text: message(reason) })
      }
    },
    [router]
  )

  /* ---- 2. the spreadsheet ---- */

  const sheet = useMemo((): { rows: BatchRow[]; problems: RowProblem[]; error: string | null } => {
    if (csvText === null) return { rows: [], problems: [], error: null }
    try {
      return { ...readBatch(parseCsv(csvText), kind), error: null }
    } catch (reason) {
      return { rows: [], problems: [], error: reason instanceof CsvError ? reason.message : 'This file could not be read.' }
    }
  }, [csvText, kind])

  const sheetReady = csvText !== null && !sheet.error && sheet.problems.length === 0 && sheet.rows.length > 0
  const filesNeeded = useMemo(() => imageFilesNeeded(sheet.rows), [sheet.rows])
  const filesMissing = filesNeeded.filter(name => !uploads[name] && !uploads[name.toLowerCase()])

  const chooseSheet = async (file: File | undefined) => {
    if (!file) return
    setPublished(null)
    setPublishNotice(null)
    setFileName(file.name)
    setCsvText(await file.text())
  }

  /* ---- 3. images ---- */

  const uploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy('images')
    let done = 0
    try {
      for (const file of Array.from(files)) {
        setImageNotice({ tone: 'info', text: `Uploading ${file.name} (${done + 1} of ${files.length})…` })
        const form = new FormData()
        form.append('file', file, file.name)
        const answer = await api<{ name: string; hash: string }>('/api/admin/image/', { method: 'POST', body: form })
        setUploads(current => ({ ...current, [file.name]: answer.hash, [file.name.toLowerCase()]: answer.hash }))
        done++
      }
      setImageNotice({ tone: 'good', text: `${done} image${done === 1 ? '' : 's'} uploaded.` })
    } catch (reason) {
      fail(reason, setImageNotice)
    } finally {
      setBusy(null)
    }
  }

  /* ---- 4. publish ---- */

  const publish = async () => {
    setBusy('publish')
    setPublished(null)
    try {
      const inputs = []
      for (const [index, row] of sheet.rows.entries()) {
        setPublishNotice({ tone: 'info', text: `Publishing metadata ${index + 1} of ${sheet.rows.length}: ${row.name}…` })
        const imageHash = imageHashFor(row, uploads)
        if (!imageHash) throw new Error(`Row ${row.line}: the image "${row.image}" has not been uploaded.`)
        const cells = cellsOf(row)
        const key = JSON.stringify([kind, cells, imageHash])
        let hash = metadataDone.current.get(key)
        if (!hash) {
          hash = (await postJson<{ hash: string }>('/api/admin/pin/', { kind: 'metadata', batchKind: kind, row: cells, imageHash })).hash
          metadataDone.current.set(key, hash)
        }
        inputs.push(claimInputFor(row, hash))
      }

      setPublishNotice({ tone: 'info', text: 'Building and publishing the list…' })
      const list = buildClaimList(kind, inputs)
      const answer = await postJson<{ hash: string; root: string; count: number }>('/api/admin/pin/', { kind: 'list', batchKind: kind, list })
      if (answer.root !== list.root) throw new Error('The published list does not match the one built here. Nothing on the contract was changed.')
      setPublished({ kind, root: list.root, hash: answer.hash, count: answer.count, list })
      setPublishNotice({ tone: 'good', text: `Published ${answer.count} Kaiju. The contract has not been changed yet.` })
    } catch (reason) {
      fail(reason, setPublishNotice)
    } finally {
      setBusy(null)
    }
  }

  /* ---- 5. the contract ---- */

  const loadMinter = useCallback(async () => {
    try {
      setMinter(await api<MinterAnswer>('/api/admin/minter/'))
    } catch (reason) {
      fail(reason, setContractNotice)
    }
  }, [fail])

  useEffect(() => {
    let current = true
    api<MinterAnswer>('/api/admin/minter/')
      .then(answer => {
        if (current) setMinter(answer)
      })
      .catch(reason => {
        if (current) fail(reason, setContractNotice)
      })
    return () => {
      current = false
    }
  }, [fail])

  const contract = minter?.contract ?? null
  const isOwner = Boolean(account && contract?.owner && account.address.toLowerCase() === contract.owner)
  const current = contract ? (kind === 'gated' ? contract.gated : contract.open) : null
  const currentPrice = contract ? (kind === 'gated' ? contract.gatedPriceWei : contract.openPriceWei) : null
  const listIsLive = Boolean(published && current && published.kind === kind && current.root === published.root && current.hash === published.hash)

  const send = async (label: string, build: (minterContract: ReturnType<typeof getContract<typeof MERKLE_MINTER_ABI>>) => SendableTransaction) => {
    if (!thirdwebClient) return
    const client = thirdwebClient
    setBusy('contract')
    try {
      setContractNotice({ tone: 'info', text: `${label}: approve the transaction in your wallet…` })
      const minterContract = getContract({ client, chain: ethereum, address: MERKLE_MINTER_ADDRESS, abi: MERKLE_MINTER_ABI })
      const { transactionHash } = await sendOnMainnet(wallet, build(minterContract))
      setContractNotice({ tone: 'info', text: `${label}: sent. Waiting for the network to confirm…` })
      const receipt = await waitForReceipt({ client, chain: ethereum, transactionHash })
      if (receipt.status !== 'success') throw new Error(`${label}: the transaction failed on the network, so nothing changed.`)
      await loadMinter()
      setContractNotice({ tone: 'good', text: `${label}: done.` })
    } catch (reason) {
      const text = message(reason)
      setContractNotice({ tone: 'bad', text: /reject|denied|cancel/i.test(text) ? `${label}: cancelled in the wallet. Nothing changed.` : text })
    } finally {
      setBusy(null)
    }
  }

  const priceWei = useMemo(() => {
    const text = price.trim()
    if (!/^\d+(\.\d{1,18})?$/.test(text)) return null
    try {
      return toWei(text)
    } catch {
      return null
    }
  }, [price])

  /* ---- 6. the claim service ---- */

  const refreshService = async () => {
    setBusy('service')
    setServiceNotice({ tone: 'info', text: 'Loading the list into the claim service…' })
    try {
      const answer = await postJson<{ refresh: ServiceAnswer; service: ServiceAnswer | null }>('/api/admin/minter/', { action: 'refresh' })
      setMinter(previous => (previous ? { ...previous, service: answer.service } : previous))
      setServiceNotice(
        answer.refresh.ok
          ? { tone: 'good', text: 'The claim service has loaded the list.' }
          : answer.refresh.status === 0
            ? { tone: 'info', text: 'No answer yet. A long list can take a few minutes: press "Check status" in a minute, and load again if the list is still not current.' }
            : { tone: 'bad', text: `The claim service did not load the list (answer ${answer.refresh.status}).` }
      )
    } catch (reason) {
      fail(reason, setServiceNotice)
    } finally {
      setBusy(null)
    }
  }

  const signOut = async () => {
    await fetch('/api/admin/session/', { method: 'DELETE' }).catch(() => null)
    router.refresh()
  }

  const service = minter?.service ?? null
  const shownProblems = sheet.problems.slice(0, 50)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
        <p>
          Signed in as <span className="font-mono">{short(signedInAs)}</span>
        </p>
        <button type="button" onClick={signOut} className={secondary}>
          Sign out
        </button>
      </div>

      {/* 1 */}
      <section className={card} aria-labelledby="step-kind">
        <h2 id="step-kind" className={h2}>1. Kind of release</h2>
        <p className={lead}>The contract keeps one open list and one gated list. Updating one leaves the other as it is.</p>
        <fieldset className="space-y-3">
          <legend className="sr-only">Kind of release</legend>
          <label className="flex items-start gap-3" htmlFor="batch-kind-open">
            <input id="batch-kind-open" type="radio" name="kind" className="mt-1" checked={kind === 'open'} onChange={() => setKind('open')} disabled={busy !== null} />
            <span>
              <span className="font-semibold">Open</span>: first come, first served. Anyone can mint any Kaiju on the list from the home page, at the open price.
            </span>
          </label>
          <label className="flex items-start gap-3" htmlFor="batch-kind-gated">
            <input id="batch-kind-gated" type="radio" name="kind" className="mt-1" checked={kind === 'gated'} onChange={() => setKind('gated')} disabled={busy !== null} />
            <span>
              <span className="font-semibold">Gated</span>: each Kaiju is reserved for one wallet, named in a &quot;recipient&quot; column. Only that wallet&apos;s Kaiju can be minted to it, at the gated price.
            </span>
          </label>
        </fieldset>
      </section>

      {/* 2 */}
      <section className={card} aria-labelledby="step-sheet">
        <h2 id="step-sheet" className={h2}>2. Spreadsheet</h2>
        <p className={lead}>
          One row per Kaiju, saved as CSV, with these columns: <span className="font-mono text-sm">{columnsFor(kind).join(', ')}</span>.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="font-semibold" htmlFor="batch-sheet">Choose the CSV file</label>
          <input id="batch-sheet" type="file" accept=".csv,text/csv" disabled={busy !== null} onChange={event => void chooseSheet(event.target.files?.[0])} />
          <button type="button" className={secondary} onClick={() => saveFile(`kaiju-${kind}-batch-template.csv`, `${columnsFor(kind).join(',')}\n`, 'text/csv')}>
            Download an empty template
          </button>
        </div>

        <div role="status" aria-live="polite" className="mt-4">
          {sheet.error && <p className="text-red-700">{sheet.error}</p>}
          {csvText !== null && !sheet.error && sheet.problems.length > 0 && (
            <>
              <p className="mb-2 font-semibold text-red-700">
                {fileName}: {sheet.problems.length} thing{sheet.problems.length === 1 ? '' : 's'} to fix before anything is published.
              </p>
              <ul className="list-disc space-y-1 pl-6 text-red-700">
                {shownProblems.map((problem, index) => (
                  <li key={index}>
                    {problem.line > 0 ? `Row ${problem.line}, ` : ''}
                    {problem.column}: {problem.message}
                  </li>
                ))}
              </ul>
              {sheet.problems.length > shownProblems.length && <p className="mt-2 text-red-700">…and {sheet.problems.length - shownProblems.length} more.</p>}
            </>
          )}
          {sheetReady && (
            <p className="text-green-800">
              {fileName}: {sheet.rows.length} Kaiju, no problems found.
            </p>
          )}
        </div>

        {sheetReady && (
          <div className="mt-4 max-h-80 overflow-auto rounded border border-gray-200">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Kaiju in this batch</caption>
              <thead className="bg-gray-100">
                <tr>
                  <th scope="col" className="p-2">Row</th>
                  <th scope="col" className="p-2">Name</th>
                  <th scope="col" className="p-2">NFC ID</th>
                  <th scope="col" className="p-2">Born</th>
                  <th scope="col" className="p-2">Batch</th>
                  <th scope="col" className="p-2">Image</th>
                  {kind === 'gated' && <th scope="col" className="p-2">Recipient</th>}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map(row => (
                  <tr key={row.line} className="border-t border-gray-100">
                    <td className="p-2">{row.line}</td>
                    <td className="p-2">{row.name}</td>
                    <td className="p-2 font-mono">{row.nfcId}</td>
                    <td className="p-2">{row.dob}</td>
                    <td className="p-2">{row.batch}</td>
                    <td className="p-2 font-mono">{imageHashFor(row, uploads) ? short(imageHashFor(row, uploads) as string) : `${row.image} (not uploaded)`}</td>
                    {kind === 'gated' && <td className="p-2 font-mono">{short(row.recipient ?? '')}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3 */}
      <section className={card} aria-labelledby="step-images">
        <h2 id="step-images" className={h2}>3. Images</h2>
        <p className={lead}>
          The image column can hold an IPFS address, or the file name of an image uploaded here (PNG, JPEG, GIF or WebP, up to 4 MB each).
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="font-semibold" htmlFor="batch-images">Upload images</label>
          <input id="batch-images" type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple disabled={busy !== null} onChange={event => void uploadImages(event.target.files)} />
        </div>
        {sheetReady && filesNeeded.length > 0 && (
          <p className={`mt-3 ${filesMissing.length > 0 ? 'text-red-700' : 'text-green-800'}`}>
            {filesMissing.length > 0
              ? `Still to upload: ${filesMissing.slice(0, 10).join(', ')}${filesMissing.length > 10 ? ` and ${filesMissing.length - 10} more` : ''}.`
              : 'Every image the spreadsheet names has been uploaded.'}
          </p>
        )}
        <NoticeLine notice={imageNotice} />
      </section>

      {/* 4 */}
      <section className={card} aria-labelledby="step-publish">
        <h2 id="step-publish" className={h2}>4. Publish</h2>
        <p className={lead}>
          Publishes each Kaiju&apos;s metadata and then the list to IPFS. This changes nothing on the contract, and can be repeated.
        </p>
        <button type="button" className={primary} onClick={publish} disabled={!sheetReady || filesMissing.length > 0 || busy !== null}>
          {busy === 'publish' ? 'Publishing…' : sheetReady ? `Publish ${sheet.rows.length} Kaiju` : 'Publish'}
        </button>
        <NoticeLine notice={publishNotice} />
        {published && (
          <dl className="mt-2 space-y-3">
            <div>
              <dt className="font-semibold">Merkle root</dt>
              <dd className={code}>{published.root}</dd>
            </div>
            <div>
              <dt className="font-semibold">List address</dt>
              <dd className={code}>{published.hash}</dd>
            </div>
            <div>
              <button type="button" className={secondary} onClick={() => saveFile(`kaiju-${published.kind}-list-${published.hash}.json`, JSON.stringify(published.list), 'application/json')}>
                Download the list
              </button>
            </div>
          </dl>
        )}
      </section>

      {/* 5 */}
      <section className={card} aria-labelledby="step-contract">
        <h2 id="step-contract" className={h2}>5. Mint contract</h2>
        <p className={lead}>
          Each step is a transaction from the contract owner&apos;s wallet, which you approve in the wallet. Minting is stopped for everyone between Pause and Unpause.
        </p>

        {!contract ? (
          <p role="status" className={minter ? 'text-red-700' : 'text-gray-700'}>
            {minter ? 'The contract could not be read right now. Reload the page to try again.' : 'Reading the contract…'}
          </p>
        ) : (
          <>
            <dl className="mb-4 grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              <dt className="font-semibold">Contract</dt>
              <dd className="font-mono text-sm">{contract.address}</dd>
              <dt className="font-semibold">Minting</dt>
              <dd>{contract.paused ? 'Paused' : 'Open'}</dd>
              <dt className="font-semibold">Owner</dt>
              <dd className="font-mono text-sm">{contract.owner ?? 'unknown'}</dd>
              <dt className="font-semibold">{kind === 'gated' ? 'Gated' : 'Open'} list now</dt>
              <dd className="font-mono text-sm">{current?.hash || 'none'}</dd>
              <dt className="font-semibold">{kind === 'gated' ? 'Gated' : 'Open'} price now</dt>
              <dd>{currentPrice ? `${ethOf(currentPrice)} ETH` : 'unknown'}</dd>
            </dl>

            {!thirdwebClient && (
              <p role="status" className="mb-4 text-red-700">Wallet connection is unavailable right now, so the contract cannot be updated from this page.</p>
            )}

            <div className="mb-4 flex flex-wrap items-center gap-4">
              <SharedConnectButton label="Connect the owner wallet" />
              {account && !isOwner && <p className="text-red-700">The connected wallet is not the contract owner, so it cannot send these.</p>}
            </div>

            <ol className="space-y-4">
              <li className="flex flex-wrap items-center gap-3">
                <button type="button" className={secondary} disabled={!isOwner || contract.paused || busy !== null} onClick={() => void send('Pause', minterContract => prepareContractCall({ contract: minterContract, method: 'pause' }))}>
                  Pause minting
                </button>
                <span className="text-gray-700">{contract.paused ? 'Already paused.' : 'Needed before the list can be changed.'}</span>
              </li>
              <li className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={secondary}
                  disabled={!isOwner || !contract.paused || !published || published.kind !== kind || listIsLive || busy !== null}
                  onClick={() =>
                    published &&
                    void send('Update list', minterContract =>
                      prepareContractCall({
                        contract: minterContract,
                        method: 'updateMerkleTree',
                        params: [{ root: published.root as `0x${string}`, dataIPFSHash: published.hash }, kind === 'gated' ? 1 : 0],
                      })
                    )
                  }
                >
                  Set the {kind} list
                </button>
                <span className="text-gray-700">
                  {listIsLive ? 'The contract names the list published above.' : published && published.kind === kind ? `Will set ${short(published.hash)}.` : 'Publish a list in step 4 first.'}
                </span>
              </li>
              <li className="flex flex-wrap items-center gap-3">
                <label className="font-semibold" htmlFor="batch-price">New {kind} price in ETH</label>
                <input id="batch-price" inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} placeholder="0.05" className="w-32 rounded border border-gray-400 px-3 py-2" />
                <button
                  type="button"
                  className={secondary}
                  disabled={!isOwner || priceWei === null || busy !== null}
                  onClick={() =>
                    priceWei !== null &&
                    void send('Set price', minterContract =>
                      prepareContractCall({ contract: minterContract, method: kind === 'gated' ? 'updateGatedPrice' : 'updatePrice', params: [priceWei] })
                    )
                  }
                >
                  Set the price
                </button>
                <span className="text-gray-700">Skip this to keep the current price.</span>
              </li>
              <li className="flex flex-wrap items-center gap-3">
                <button type="button" className={secondary} disabled={!isOwner || !contract.paused || busy !== null} onClick={() => void send('Unpause', minterContract => prepareContractCall({ contract: minterContract, method: 'unpause' }))}>
                  Unpause minting
                </button>
                <span className="text-gray-700">{contract.paused ? 'Minting stays stopped until this is sent.' : 'Minting is open.'}</span>
              </li>
            </ol>
          </>
        )}
        <NoticeLine notice={contractNotice} />
      </section>

      {/* 6 */}
      <section className={card} aria-labelledby="step-service">
        <h2 id="step-service" className={h2}>6. Claim service</h2>
        {kind === 'gated' ? (
          <p className="text-gray-700">
            Nothing to do for a gated release: the claim service only hands out the open list. A gated list is read straight from IPFS by the page its recipients mint on.
          </p>
        ) : (
          <>
            <p className={lead}>
              The home page gets the boxes it offers from the claim service, which has to load the list the contract now names. Do this after the list is set.
            </p>
            <button type="button" className={primary} onClick={refreshService} disabled={!minter?.canRefresh || busy !== null}>
              {busy === 'service' ? 'Loading…' : 'Load the list into the claim service'}
            </button>{' '}
            <button type="button" className={secondary} onClick={() => void loadMinter()} disabled={busy !== null}>
              Check status
            </button>
            {minter && !minter.canRefresh && <p className="mt-3 text-red-700">The claim service&apos;s admin token is not set on this site, so this step is unavailable here.</p>}
            <NoticeLine notice={serviceNotice} />
            {service && (
              <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
                <dt className="font-semibold">Service status</dt>
                <dd>{typeof service.body?.status === 'string' ? service.body.status : service.ok ? 'ok' : `no answer (${service.status})`}</dd>
                <dt className="font-semibold">Boxes available</dt>
                <dd>{typeof service.body?.availableClaims === 'number' ? service.body.availableClaims : 'unknown'}</dd>
                <dt className="font-semibold">List is current</dt>
                <dd>{typeof service.body?.cacheCurrent === 'boolean' ? (service.body.cacheCurrent ? 'Yes' : 'No') : 'unknown'}</dd>
              </dl>
            )}
          </>
        )}
      </section>
    </div>
  )
}
