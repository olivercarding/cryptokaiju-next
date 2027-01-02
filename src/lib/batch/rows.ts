// src/lib/batch/rows.ts
// Turns the rows of a batch spreadsheet into checked Kaiju entries, and an
// entry into the metadata file that is published for it. Every problem is
// reported with its row and column, so the spreadsheet can be fixed in one go
// before anything is uploaded.

import { getAddress, isAddress } from 'thirdweb/utils'
import type { CsvTable } from './csv'
import { nfcIdToBytes32, type BatchKind, type ClaimInput } from './merkle'

/** Spreadsheet columns, in the order the batch spreadsheets have always used. */
export const COLUMNS = [
  'name',
  'description',
  'dob',
  'colour',
  'gender',
  'class',
  'skill',
  'mouth',
  'eye',
  'accessory',
  'batch',
  'nfcid',
  'imageIPFSHash',
  'background',
  'backgroundPattern',
] as const
/** Gated releases also say which wallet each Kaiju is for. */
export const GATED_COLUMN = 'recipient'

export const columnsFor = (kind: BatchKind): string[] => (kind === 'gated' ? [...COLUMNS, GATED_COLUMN] : [...COLUMNS])

export interface BatchRow {
  /** Row number as the spreadsheet shows it (the column names are row 1). */
  line: number
  name: string
  description: string
  /** Date of birth as YYYY-MM-DD. */
  dob: string
  /** The same date in seconds since 1970, UTC, as the contract stores it. */
  birthday: number
  colour: string
  gender: string
  class: string
  skill: string
  mouth: string
  eye: string
  accessory: string
  batch: string
  /** NFC chip ID in capitals, as printed: "046020BA4E6E80". */
  nfcId: string
  /** An IPFS address, or the file name of an image uploaded on the page. */
  image: string
  background: string
  backgroundPattern: string
  /** Gated releases only, in checksum form. */
  recipient?: string
}

export interface RowProblem {
  /** Spreadsheet row, or 0 for a problem with the file as a whole. */
  line: number
  column: string
  message: string
}

export const MAX_TEXT = 2000

/** CIDv0 ("Qm…", 46 characters) or CIDv1 ("baf…"). */
export function isIpfsHash(value: string): boolean {
  return /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(value) || /^baf[a-z2-7]{50,70}$/.test(value)
}

/** The 46-character form the contract insists on for the list itself. */
export function isCidV0(value: string): boolean {
  return /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(value)
}

/**
 * A wallet address in checksum form, or null. Written all in one letter case
 * it is taken as it is; in mixed case its built-in checksum must be right,
 * which catches a mistyped character.
 */
export function readAddress(value: string): string | null {
  const text = value.trim()
  if (!/^0x[0-9a-fA-F]{40}$/.test(text)) return null
  const digits = text.slice(2)
  if (digits === digits.toLowerCase() || digits === digits.toUpperCase()) return getAddress('0x' + digits.toLowerCase())
  return isAddress(text) ? getAddress(text) : null
}

const isImageFileName = (value: string) => /^[^/\\]{1,200}\.(png|jpe?g|gif|webp)$/i.test(value)

/**
 * A date of birth as a calendar day. Accepts YYYY-MM-DD, and day/month/year or
 * month/day/year only when it cannot be read both ways (earlier spreadsheets
 * used both). The contract stores midnight UTC of that day.
 */
export function parseDob(text: string): { iso: string; seconds: number } | { error: string } {
  const value = text.trim()
  let year: number, month: number, day: number
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value)
  const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (iso) {
    ;[year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  } else if (slashed) {
    const [first, second] = [Number(slashed[1]), Number(slashed[2])]
    year = Number(slashed[3])
    if (first > 12 && second <= 12) [day, month] = [first, second]
    else if (second > 12 && first <= 12) [month, day] = [first, second]
    else if (first === second) [day, month] = [first, second]
    else return { error: `"${value}" could be two different dates. Write it as YYYY-MM-DD.` }
  } else {
    return { error: 'Write the date as YYYY-MM-DD.' }
  }
  const ms = Date.UTC(year, month - 1, day)
  const date = new Date(ms)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return { error: `"${value}" is not a real date.` }
  }
  if (year < 1970 || year > 2100) return { error: 'The year must be between 1970 and 2100.' }
  return { iso: date.toISOString().slice(0, 10), seconds: ms / 1000 }
}

/**
 * Every row of the spreadsheet as an entry, with everything that is wrong
 * with it. Nothing should be uploaded while `problems` is not empty.
 */
export function readBatch(table: CsvTable, kind: BatchKind): { rows: BatchRow[]; problems: RowProblem[] } {
  const problems: RowProblem[] = []
  const wanted = columnsFor(kind)
  const position = new Map(table.headers.map((header, index) => [header.toLowerCase(), index]))

  for (const column of wanted) {
    if (!position.has(column.toLowerCase())) problems.push({ line: 0, column, message: `The "${column}" column is missing.` })
  }
  if (kind === 'open' && position.has(GATED_COLUMN)) {
    problems.push({
      line: 0,
      column: GATED_COLUMN,
      message: 'This spreadsheet has a "recipient" column, which belongs to a gated release. Choose "Gated", or remove the column.',
    })
  }
  if (problems.length > 0) return { rows: [], problems }

  const cell = (row: string[], column: string) => (row[position.get(column.toLowerCase()) as number] ?? '').trim()
  const rows: BatchRow[] = []

  table.rows.forEach((raw, index) => {
    const line = index + 2
    const problem = (column: string, message: string) => problems.push({ line, column, message })
    const text = (column: string) => {
      const value = cell(raw, column)
      if (value === '') problem(column, 'This cell is empty.')
      else if (value.length > MAX_TEXT) problem(column, `This cell is longer than ${MAX_TEXT} characters.`)
      return value
    }

    const dobText = text('dob')
    const dob = dobText === '' ? null : parseDob(dobText)
    if (dob && 'error' in dob) problem('dob', dob.error)

    const nfcId = text('nfcid').toUpperCase()
    if (nfcId !== '' && !/^[0-9A-F]{8,20}$/.test(nfcId)) {
      problem('nfcid', 'An NFC ID is 8 to 20 characters, using only 0-9 and A-F.')
    }

    const image = text('imageIPFSHash')
    if (image !== '' && !isIpfsHash(image) && !isImageFileName(image)) {
      problem('imageIPFSHash', 'Give the image\'s IPFS address, or the file name of an image uploaded on this page.')
    }

    let recipient: string | undefined
    if (kind === 'gated') {
      const value = text(GATED_COLUMN)
      if (value !== '') {
        const address = readAddress(value)
        if (address) recipient = address
        else problem(GATED_COLUMN, 'This is not a wallet address.')
      }
    }

    rows.push({
      line,
      name: text('name'),
      description: text('description'),
      dob: dob && 'iso' in dob ? dob.iso : dobText,
      birthday: dob && 'seconds' in dob ? dob.seconds : 0,
      colour: text('colour'),
      gender: text('gender'),
      class: text('class'),
      skill: text('skill'),
      mouth: text('mouth'),
      eye: text('eye'),
      accessory: text('accessory'),
      batch: text('batch'),
      nfcId,
      image,
      background: text('background'),
      backgroundPattern: text('backgroundPattern'),
      ...(recipient ? { recipient } : {}),
    })
  })

  // The original scripts refused repeats of these three; so does this.
  const repeats: Array<[keyof BatchRow & string, string, string]> = [
    ['nfcId', 'nfcid', 'NFC ID'],
    ['name', 'name', 'name'],
    ['description', 'description', 'description'],
  ]
  for (const [field, column, label] of repeats) {
    const first = new Map<string, number>()
    for (const row of rows) {
      const value = String(row[field])
      if (value === '') continue
      const earlier = first.get(value)
      if (earlier === undefined) first.set(value, row.line)
      else problems.push({ line: row.line, column, message: `Same ${label} as row ${earlier}.` })
    }
  }

  problems.sort((a, b) => a.line - b.line)
  return { rows, problems }
}

/** File names the spreadsheet refers to in place of an IPFS address. */
export function imageFilesNeeded(rows: BatchRow[]): string[] {
  return [...new Set(rows.map(row => row.image).filter(image => image !== '' && !isIpfsHash(image)))]
}

/** The row's image as an IPFS address, or null while its file has not been uploaded. */
export function imageHashFor(row: BatchRow, uploads: Record<string, string>): string | null {
  if (isIpfsHash(row.image)) return row.image
  return uploads[row.image] ?? uploads[row.image.toLowerCase()] ?? null
}

export const IMAGE_GATEWAY = 'https://gateway.pinata.cloud/ipfs/'

export interface KaijuMetadata {
  name: string
  image: string
  description: string
  attributes: Array<{ trait_type: string; value: string }>
  external_uri: string
}

/**
 * The metadata file published for one Kaiju. Same fields, names and order as
 * every Kaiju minted through this contract so far.
 */
export function buildMetadata(row: BatchRow, imageHash: string): KaijuMetadata {
  const traits: Array<[string, string]> = [
    ['batch', row.batch],
    ['nfc', row.nfcId],
    ['dob', row.dob],
    ['colour', row.colour],
    ['gender', row.gender],
    ['class', row.class],
    ['skill', row.skill],
    ['mouth', row.mouth],
    ['eye', row.eye],
    ['accessory', row.accessory],
    ['background', row.background],
    ['background_pattern', row.backgroundPattern],
  ]
  return {
    name: row.name,
    image: `${IMAGE_GATEWAY}${imageHash}`,
    description: row.description,
    attributes: traits.map(([trait_type, value]) => ({ trait_type, value })),
    external_uri: 'https://cryptokaiju.io',
  }
}

/** What the list needs to know about a row once its metadata is published. */
export function claimInputFor(row: BatchRow, tokenUri: string): ClaimInput {
  return {
    nfcId: nfcIdToBytes32(row.nfcId),
    tokenUri,
    birthday: row.birthday,
    ...(row.recipient ? { recipient: row.recipient } : {}),
  }
}
