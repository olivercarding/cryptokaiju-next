// The batch admin page's own logic: reading the spreadsheet, checking each
// row, writing the metadata, and building the list the contract verifies
// mints against. The list is compared with lists made by the project's
// original generator scripts (batchListFixture.json), because the contract
// and the claim service read the same format.
import { describe, expect, it } from 'vitest'
import { CsvError, parseCsv } from '@/lib/batch/csv'
import { buildClaimList, checkClaimList, nfcIdToBytes32, proofLeadsToRoot, type BatchKind, type ClaimList } from '@/lib/batch/merkle'
import { buildMetadata, claimInputFor, columnsFor, imageFilesNeeded, imageHashFor, isCidV0, isIpfsHash, parseDob, readBatch } from '@/lib/batch/rows'
import fixture from './batchListFixture.json'

type Sample = { inputs: Array<{ nfc: string; tokenUri: string; dob: string; recipient?: string }>; list: ClaimList }
const samples = fixture as unknown as Record<string, Sample>

const IMAGE = 'QmbCcMF4XL3vFTvDHRbNwcGGfjiGL59JBpzphmjokMqDMp'
const HEADER = columnsFor('open').join(',')
const line = (over: Partial<Record<string, string>> = {}) => {
  const base: Record<string, string> = {
    name: 'Yuki', description: 'A ghostly firestarter', dob: '2022-10-31', colour: 'Blue', gender: 'Female', class: 'Mythical',
    skill: 'Magic', mouth: 'Shocked', eye: 'Classic', accessory: 'none', batch: 'Uri', nfcid: '048025BA4E6E80',
    imageIPFSHash: IMAGE, background: '2F1152', backgroundPattern: 'GM', ...over,
  }
  return (cols: string[]) => cols.map(col => (/[",\n]/.test(base[col] ?? '') ? `"${(base[col] ?? '').replace(/"/g, '""')}"` : base[col] ?? '')).join(',')
}
const sheet = (kind: BatchKind, ...rows: Array<Partial<Record<string, string>>>) =>
  parseCsv([columnsFor(kind).join(','), ...rows.map(row => line(row)(columnsFor(kind)))].join('\n'))

describe('reading the spreadsheet', () => {
  it('reads quoted cells with commas, quotes and line breaks in them', () => {
    const table = parseCsv('\uFEFFname,description\r\nAl,"Hey, ""good"" looking\nwhat\'s cooking?"\r\n\r\n Bo , plain \r\n')
    expect(table.headers).toEqual(['name', 'description'])
    expect(table.rows).toEqual([['Al', 'Hey, "good" looking\nwhat\'s cooking?'], ['Bo', 'plain']])
  })

  it('leaves out blank rows and fills short rows', () => {
    expect(parseCsv('a,b,c\n1,2\n,,\n').rows).toEqual([['1', '2', '']])
  })

  it('refuses a file it cannot read as a table', () => {
    expect(() => parseCsv('')).toThrow(CsvError)
    expect(() => parseCsv('a,b\n')).toThrow(/no rows/)
    expect(() => parseCsv('a,a\n1,2')).toThrow(/twice/)
    expect(() => parseCsv('a,b\n1,"2')).toThrow(/never closed/)
    expect(() => parseCsv('a,b\n1,2,3')).toThrow(/more cells/)
  })
})

describe('dates of birth', () => {
  it('reads YYYY-MM-DD as midnight UTC, the value already on the contract for the live list', () => {
    expect(parseDob('2025-01-01')).toEqual({ iso: '2025-01-01', seconds: 1735689600 })
    expect(parseDob('1992-06-22')).toEqual({ iso: '1992-06-22', seconds: 709171200 })
  })

  it('reads a slashed date only when it can mean one day', () => {
    expect(parseDob('10/31/2022')).toEqual({ iso: '2022-10-31', seconds: 1667174400 })
    expect(parseDob('31/10/2022')).toEqual({ iso: '2022-10-31', seconds: 1667174400 })
    expect(parseDob('5/5/2022')).toMatchObject({ iso: '2022-05-05' })
    expect(parseDob('03/04/2025')).toMatchObject({ error: expect.stringContaining('two different dates') })
  })

  it('refuses dates that do not exist or that the contract cannot hold', () => {
    expect(parseDob('2023-02-30')).toHaveProperty('error')
    expect(parseDob('1969-12-31')).toHaveProperty('error')
    expect(parseDob('yesterday')).toHaveProperty('error')
  })
})

describe('checking the rows', () => {
  it('accepts a complete open row and tidies it', () => {
    const { rows, problems } = readBatch(sheet('open', { nfcid: '048025ba4e6e80', dob: '10/31/2022' }), 'open')
    expect(problems).toEqual([])
    expect(rows[0]).toMatchObject({ line: 2, nfcId: '048025BA4E6E80', dob: '2022-10-31', birthday: 1667174400, image: IMAGE })
    expect(rows[0].recipient).toBeUndefined()
  })

  it('accepts column names in any letter case, as earlier spreadsheets had them', () => {
    const table = parseCsv(`${HEADER.replace('nfcid', 'nfcId').replace('imageIPFSHash', 'imageipfshash')}\n${line()(columnsFor('open'))}`)
    expect(readBatch(table, 'open').problems).toEqual([])
  })

  it('names the missing column, and the row and column of each bad cell', () => {
    const missing = readBatch(parseCsv('name,description\nA,B'), 'open')
    expect(missing.rows).toEqual([])
    expect(missing.problems.map(problem => problem.column)).toContain('nfcid')

    const { problems } = readBatch(
      sheet('open', {}, { name: '', nfcid: 'NOT-AN-ID', dob: '2023-02-30', imageIPFSHash: 'picture', description: 'Another one' }),
      'open'
    )
    expect(problems.map(problem => `${problem.line}:${problem.column}`).sort()).toEqual(['3:dob', '3:imageIPFSHash', '3:name', '3:nfcid'])
  })

  it('refuses repeated NFC IDs, names and descriptions', () => {
    const { problems } = readBatch(sheet('open', {}, {}), 'open')
    expect(problems.map(problem => problem.message)).toEqual(['Same NFC ID as row 2.', 'Same name as row 2.', 'Same description as row 2.'])
  })

  it('a gated release needs a wallet for every Kaiju; an open one must not have the column', () => {
    const wallet = '0x7205a1b9c5cf6494ba2ceb5adcca831c05536912'
    const good = readBatch(sheet('gated', { recipient: wallet }), 'gated')
    expect(good.problems).toEqual([])
    expect(good.rows[0].recipient).toBe('0x7205A1B9C5cf6494ba2CEb5adCca831C05536912')

    expect(readBatch(sheet('gated', { recipient: '0x1234' }), 'gated').problems).toMatchObject([{ line: 2, column: 'recipient' }])
    // One wrong letter case in a checksummed address is a typing mistake.
    expect(readBatch(sheet('gated', { recipient: '0x7205a1B9C5cf6494ba2CEb5adCca831C05536912' }), 'gated').problems).toMatchObject([{ line: 2, column: 'recipient' }])
    expect(readBatch(sheet('gated', { recipient: wallet.toUpperCase().replace('0X', '0x') }), 'gated').rows[0].recipient).toBe(good.rows[0].recipient)
    expect(readBatch(sheet('gated', { recipient: '' }), 'gated').problems).toMatchObject([{ line: 2, column: 'recipient' }])
    expect(readBatch(sheet('open', {}), 'gated').problems).toMatchObject([{ line: 0, column: 'recipient' }])
    expect(readBatch(sheet('gated', { recipient: wallet }), 'open').problems).toMatchObject([{ line: 0, column: 'recipient' }])
  })

  it('lets the image cell name an uploaded file in place of an address', () => {
    const { rows, problems } = readBatch(sheet('open', { imageIPFSHash: 'yuki.png' }, { name: 'B', description: 'B', nfcid: '04000000000001' }), 'open')
    expect(problems).toEqual([])
    expect(imageFilesNeeded(rows)).toEqual(['yuki.png'])
    expect(imageHashFor(rows[0], {})).toBeNull()
    expect(imageHashFor(rows[0], { 'yuki.png': IMAGE })).toBe(IMAGE)
    expect(imageHashFor(rows[1], {})).toBe(IMAGE)
  })

  it('knows the two kinds of IPFS address, and which one the contract takes for the list', () => {
    const v1 = 'bafkreiexvhs5ph7htdlxnkffktmvyqghqqcofio3vnbeo3pmlcnmhevtjm'
    expect(isIpfsHash(IMAGE)).toBe(true)
    expect(isIpfsHash(v1)).toBe(true)
    expect(isIpfsHash('Qmshort')).toBe(false)
    expect(isCidV0(IMAGE)).toBe(true)
    expect(isCidV0(v1)).toBe(false)
    expect(IMAGE).toHaveLength(46)
  })
})

describe('metadata', () => {
  it('has the fields, names and order of the Kaiju already minted', () => {
    const { rows } = readBatch(sheet('open', {}), 'open')
    const metadata = buildMetadata(rows[0], IMAGE)
    expect(Object.keys(metadata)).toEqual(['name', 'image', 'description', 'attributes', 'external_uri'])
    expect(metadata.image).toBe(`https://gateway.pinata.cloud/ipfs/${IMAGE}`)
    expect(metadata.attributes.map(trait => trait.trait_type)).toEqual([
      'batch', 'nfc', 'dob', 'colour', 'gender', 'class', 'skill', 'mouth', 'eye', 'accessory', 'background', 'background_pattern',
    ])
    expect(metadata.attributes.find(trait => trait.trait_type === 'nfc')?.value).toBe('048025BA4E6E80')
    expect(metadata.external_uri).toBe('https://cryptokaiju.io')
  })
})

describe('the list', () => {
  it('writes an NFC ID as the contract stores it', () => {
    // The entry on the live open list.
    expect(nfcIdToBytes32('045D11BA4E6E80')).toBe('0x3034354431314241344536453830000000000000000000000000000000000000')
    expect(() => nfcIdToBytes32('')).toThrow()
    expect(() => nfcIdToBytes32('x'.repeat(33))).toThrow()
  })

  const cases = Object.entries(samples).map(([name, sample]) => [name, sample] as const)

  it.each(cases)('%s: is identical to the original generator\'s list', (name, sample) => {
    const kind: BatchKind = name.startsWith('gated') ? 'gated' : 'open'
    const inputs = sample.inputs.map(input => {
      const dob = parseDob(input.dob)
      if ('error' in dob) throw new Error(dob.error)
      return { nfcId: nfcIdToBytes32(input.nfc), tokenUri: input.tokenUri, birthday: dob.seconds, ...(kind === 'gated' ? { recipient: readRecipient(input.recipient as string) } : {}) }
    })
    const list = buildClaimList(kind, inputs)
    expect(list).toEqual(sample.list)
    expect(JSON.stringify(list)).toBe(JSON.stringify(sample.list))
    expect(checkClaimList(kind, list)).toBeNull()
  })

  function readRecipient(address: string): string {
    const { rows, problems } = readBatch(sheet('gated', { recipient: address }), 'gated')
    expect(problems).toEqual([])
    return rows[0].recipient as string
  }

  it('gives the same list whatever order the rows are in', () => {
    const inputs = samples.open7.inputs.map(input => ({ nfcId: nfcIdToBytes32(input.nfc), tokenUri: input.tokenUri, birthday: (parseDob(input.dob) as { seconds: number }).seconds }))
    expect(buildClaimList('open', [...inputs].reverse())).toEqual(samples.open7.list)
  })

  it('every proof leads to the root, and to no other', () => {
    const { list } = samples.gated7
    for (const claim of Object.values(list.claims)) {
      expect(proofLeadsToRoot('gated', claim, list.root)).toBe(true)
      expect(proofLeadsToRoot('gated', { ...claim, recipient: '0x00000000000000000000000000000000000000ff' }, list.root)).toBe(false)
      expect(proofLeadsToRoot('open', claim, list.root)).toBe(false)
    }
  })

  it('refuses duplicates and malformed entries', () => {
    const entry = { nfcId: nfcIdToBytes32('04A1B2C3D4E580'), tokenUri: IMAGE, birthday: 1735689600 }
    expect(() => buildClaimList('open', [])).toThrow()
    expect(() => buildClaimList('open', [entry, entry])).toThrow(/twice/)
    expect(() => buildClaimList('open', [{ ...entry, birthday: 1.5 }])).toThrow()
    expect(() => buildClaimList('gated', [entry])).toThrow(/Recipient/)
  })

  it('a finished list is checked before it is published', () => {
    const good = samples.open5.list
    expect(checkClaimList('open', good)).toBeNull()
    expect(checkClaimList('gated', good)).not.toBeNull()
    expect(checkClaimList('open', null)).not.toBeNull()
    expect(checkClaimList('open', { root: good.root, claims: {} })).not.toBeNull()
    expect(checkClaimList('open', { ...good, root: samples.open3.list.root })).toMatch(/does not prove/)
    const edited = JSON.parse(JSON.stringify(good)) as ClaimList
    edited.claims['2'].tokenUri = 'QmSomethingElse'
    expect(checkClaimList('open', edited)).toMatch(/Entry 2/)
    const dropped = JSON.parse(JSON.stringify(good)) as ClaimList
    delete dropped.claims['4']
    expect(checkClaimList('open', dropped)).toMatch(/does not match/)
  })

  it('a row becomes a list entry once its metadata has an address', () => {
    const { rows } = readBatch(sheet('open', { nfcid: '045D11BA4E6E80', dob: '2025-01-01' }), 'open')
    expect(claimInputFor(rows[0], IMAGE)).toEqual({ nfcId: nfcIdToBytes32('045D11BA4E6E80'), tokenUri: IMAGE, birthday: 1735689600 })
  })
})
