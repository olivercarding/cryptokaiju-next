// src/lib/batch/csv.ts
// Reads a spreadsheet saved as CSV: quoted cells, commas and line breaks
// inside quotes, and doubled quotes, as Excel, Numbers and Google Sheets
// write them. No dependency, so the admin page stays small.

export interface CsvTable {
  headers: string[]
  /** One entry per data row; cells line up with `headers`. Blank rows are left out. */
  rows: string[][]
}

export class CsvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CsvError'
  }
}

/** More rows than any batch has had; stops a wrong file from freezing the page. */
export const MAX_CSV_ROWS = 2000

function splitRecords(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cell = ''
  let quoted = false
  let cellWasQuoted = false

  const endCell = () => {
    record.push(cellWasQuoted ? cell : cell.trim())
    cell = ''
    cellWasQuoted = false
  }
  const endRecord = () => {
    endCell()
    records.push(record)
    record = []
  }

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"' && cell.trim() === '') {
      quoted = true
      cellWasQuoted = true
      cell = ''
    } else if (char === ',') {
      endCell()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      endRecord()
    } else {
      cell += char
    }
  }
  if (quoted) throw new CsvError('A quoted cell is never closed. Check for a stray " in the file.')
  if (cell !== '' || cellWasQuoted || record.length > 0) endRecord()
  return records
}

/** The table in the file. Throws CsvError when the file cannot be read as one. */
export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^\uFEFF/, '')
  const records = splitRecords(text).filter(record => record.some(value => value.trim() !== ''))
  if (records.length === 0) throw new CsvError('The file is empty.')

  const headers = records[0].map(header => header.trim())
  if (headers.some(header => header === '')) throw new CsvError('The first row must name every column.')
  const seen = new Set<string>()
  for (const header of headers) {
    const key = header.toLowerCase()
    if (seen.has(key)) throw new CsvError(`The column "${header}" appears twice.`)
    seen.add(key)
  }

  const rows = records.slice(1)
  if (rows.length === 0) throw new CsvError('The file has column names but no rows.')
  if (rows.length > MAX_CSV_ROWS) throw new CsvError(`The file has more than ${MAX_CSV_ROWS} rows.`)
  rows.forEach((row, index) => {
    if (row.length > headers.length && row.slice(headers.length).some(value => value.trim() !== '')) {
      throw new CsvError(`Row ${index + 2} has more cells than there are columns.`)
    }
  })
  return { headers, rows: rows.map(row => headers.map((_, column) => row[column] ?? '')) }
}
