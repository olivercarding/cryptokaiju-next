// Test helper: the ABI-encoded answer of Multicall3's aggregate3 for a list
// of results (a hex string where the call succeeded, null where it failed).
const word = (value: number | bigint) => BigInt(value).toString(16).padStart(64, '0')

export function encodeAggregate3Answer(results: Array<string | null>): string {
  const tuples = results.map(result => {
    const data = (result ?? '0x').replace(/^0x/, '')
    const padded = data.padEnd(Math.ceil(data.length / 64) * 64, '0')
    return word(result === null ? 0 : 1) + word(0x40) + word(data.length / 2) + padded
  })
  let offset = results.length * 32
  const offsets = tuples.map(tuple => {
    const encoded = word(offset)
    offset += tuple.length / 2
    return encoded
  })
  return '0x' + word(0x20) + word(results.length) + offsets.join('') + tuples.join('')
}

export const uint = (value: number | bigint) => '0x' + word(value)
