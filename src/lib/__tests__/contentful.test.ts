import { beforeEach, describe, expect, it, vi } from 'vitest'

// A stand-in for the Contentful SDK. Each test sets what getEntries does.
const getEntries = vi.fn()
const createClient = vi.fn(() => ({ getEntries }))
vi.mock('contentful', () => ({ createClient }))

const batchEntry = (slug: string) => ({
  sys: { id: `id-${slug}` },
  fields: {
    batchId: '001',
    slug,
    name: 'Genesis',
    type: 'Vinyl',
    rarity: 'Rare',
    estimatedSupply: 100,
    discoveredDate: '2018-10',
  },
})

const postEntry = (slug: string) => ({
  sys: { id: `id-${slug}`, updatedAt: '2024-01-01' },
  fields: { title: 'Hello', slug, excerpt: 'An excerpt', author: 'Team', publishDate: '2024-01-01' },
})

async function load() {
  vi.resetModules()
  return {
    contentful: await import('@/lib/contentful'),
    service: (await import('@/lib/services/KaijuBatchService')).default,
  }
}

beforeEach(() => {
  getEntries.mockReset()
  createClient.mockClear()
  vi.stubEnv('CONTENTFUL_SPACE_ID', 'space')
  vi.stubEnv('CONTENTFUL_ACCESS_TOKEN', 'token')
  vi.stubEnv('ALLOW_EMPTY_CONTENT', '')
  vi.stubEnv('VERCEL_ENV', '')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('Contentful requests', () => {
  it('returns content when the request succeeds', async () => {
    const { contentful } = await load()
    getEntries.mockResolvedValue({ items: [postEntry('a'), { fields: {} }] })
    const posts = await contentful.getBlogPosts()
    expect(posts.map(post => post.fields.slug)).toEqual(['a'])
  })

  it('throws when Contentful cannot be reached, for lists and single entries', async () => {
    const { contentful } = await load()
    getEntries.mockRejectedValue(Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }))

    await expect(contentful.getBlogPosts()).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
    await expect(contentful.getBlogPostBySlug('a')).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
    await expect(contentful.getAllKaijuBatches()).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
    await expect(contentful.getKaijuBatchBySlug('a')).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
  })

  it('describes a failure without repeating the request or its settings', async () => {
    const { contentful } = await load()
    getEntries.mockRejectedValue({
      status: 401,
      sys: { id: 'AccessTokenInvalid' },
      message: '{"request":{"url":"https://cdn.contentful.com/spaces/space","headers":{"Authorization":"Bearer token"}}}',
    })
    const error = await contentful.getBlogPosts().catch(e => e)
    expect(error.message).toBe('Error fetching blog posts: 401 AccessTokenInvalid')
    expect(error.message).not.toContain('token')
    expect(error.message).not.toContain('space')
  })

  it('returns null only when the entry really does not exist', async () => {
    const { contentful } = await load()
    getEntries.mockResolvedValue({ items: [] })
    expect(await contentful.getBlogPostBySlug('missing')).toBeNull()
    expect(await contentful.getKaijuBatchBySlug('missing')).toBeNull()
  })
})

describe('missing settings', () => {
  it('throws by default', async () => {
    vi.stubEnv('CONTENTFUL_ACCESS_TOKEN', '')
    const { contentful } = await load()
    await expect(contentful.getBlogPosts()).rejects.toBeInstanceOf(contentful.ContentfulConfigError)
    await expect(contentful.getKaijuBatchBySlug('a')).rejects.toBeInstanceOf(contentful.ContentfulConfigError)
    expect(createClient).not.toHaveBeenCalled()
  })

  it('returns no content when that is explicitly allowed', async () => {
    vi.stubEnv('CONTENTFUL_SPACE_ID', '')
    vi.stubEnv('ALLOW_EMPTY_CONTENT', 'true')
    const { contentful } = await load()
    expect(await contentful.getBlogPosts()).toEqual([])
    expect(await contentful.getKaijuBatchBySlug('a')).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('ignores the switch on a production deployment', async () => {
    vi.stubEnv('CONTENTFUL_SPACE_ID', '')
    vi.stubEnv('ALLOW_EMPTY_CONTENT', 'true')
    vi.stubEnv('VERCEL_ENV', 'production')
    const { contentful } = await load()
    await expect(contentful.getBlogPosts()).rejects.toBeInstanceOf(contentful.ContentfulConfigError)
  })

  it('does not let the switch hide a failed request', async () => {
    vi.stubEnv('ALLOW_EMPTY_CONTENT', 'true')
    const { contentful } = await load()
    getEntries.mockRejectedValue(new Error('boom'))
    await expect(contentful.getBlogPosts()).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
  })
})

describe('KaijuBatchService', () => {
  it('reads Contentful every time: nothing is held in memory', async () => {
    const { service } = await load()
    getEntries.mockResolvedValue({ items: [batchEntry('genesis')] })
    expect((await service.getAllBatches()).map(batch => batch.slug)).toEqual(['genesis'])
    expect((await service.getBatchBySlug('genesis'))?.slug).toBe('genesis')

    getEntries.mockResolvedValue({ items: [] })
    expect(await service.getAllBatches()).toEqual([])
    expect(await service.getBatchBySlug('genesis')).toBeUndefined()
  })

  it('passes a Contentful failure on instead of returning nothing', async () => {
    const { service, contentful } = await load()
    getEntries.mockResolvedValue({ items: [batchEntry('genesis')] })
    await service.getAllBatches()

    getEntries.mockRejectedValue(new Error('down'))
    await expect(service.getAllBatches()).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
    await expect(service.getBatchBySlug('genesis')).rejects.toBeInstanceOf(contentful.ContentfulUnavailableError)
  })

  it('counts batches by type and rarity', async () => {
    const { service } = await load()
    getEntries.mockResolvedValue({ items: [batchEntry('a'), batchEntry('b')] })
    const batches = await service.getAllBatches()
    expect(service.getStats(batches)).toEqual({ totalBatches: 2, plushCount: 0, vinylCount: 2, legendaryCount: 0 })
    expect(service.getStats([])).toEqual({ totalBatches: 0, plushCount: 0, vinylCount: 0, legendaryCount: 0 })
  })
})
