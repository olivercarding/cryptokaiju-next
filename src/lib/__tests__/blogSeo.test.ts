import { describe, expect, it } from 'vitest'
import {
  blogPostMetadata,
  blogPostPath,
  blogPostStructuredData,
  buildBlogFeed,
  summarizeBlogPost,
  xmlEscape,
} from '@/lib/blogSeo'
import { blogPostProblems, isValidBlogPost, type BlogPost } from '@/lib/contentful'
import { createJsonLd } from '@/lib/structured-data'

function post(fields: Record<string, unknown> = {}, sys: Record<string, unknown> = {}): BlogPost {
  return {
    sys: { id: 'post-1', updatedAt: '2026-03-04T10:00:00Z', ...sys },
    fields: {
      title: 'Meet Genesis',
      slug: 'meet-genesis',
      excerpt: 'The first Kaiju.',
      author: 'Jo Bloggs',
      publishDate: '2026-03-01',
      tags: ['news', 'genesis'],
      readingTime: 4,
      featuredImage: { sys: { type: 'Asset' }, fields: { title: 'Genesis art', file: { url: '//images.ctfassets.net/s/a/genesis.png' } } },
      ...fields,
    },
  } as unknown as BlogPost
}

describe('summarizeBlogPost', () => {
  it('takes every fact from the post', () => {
    expect(summarizeBlogPost(post())).toEqual({
      title: 'Meet Genesis',
      slug: 'meet-genesis',
      path: '/blog/meet-genesis/',
      description: 'The first Kaiju.',
      author: 'Jo Bloggs',
      publishedAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-04T10:00:00.000Z',
      tags: ['news', 'genesis'],
      image: { url: 'https://images.ctfassets.net/s/a/genesis.png?w=1200&h=630&fit=fill', alt: 'Genesis art' },
      readingMinutes: 4,
    })
  })

  it('prefers the meta description, and leaves out what the post does not have', () => {
    expect(summarizeBlogPost(post({ metaDescription: 'For search engines.' })).description).toBe('For search engines.')

    const bare = summarizeBlogPost(post({ excerpt: undefined, author: undefined, tags: undefined, readingTime: undefined, featuredImage: undefined }))
    expect(bare.description).toBeUndefined()
    expect(bare.author).toBeUndefined()
    expect(bare.tags).toEqual([])
    expect(bare.image).toBeUndefined()
    expect(bare.readingMinutes).toBeUndefined()
  })

  it('ignores a featured image that is not a Contentful file', () => {
    const summary = summarizeBlogPost(post({ featuredImage: { sys: { type: 'Asset' }, fields: { file: { url: '//evil.example/x.png' } } } }))
    expect(summary.image).toBeUndefined()
  })

  it('encodes the slug in the path', () => {
    expect(blogPostPath('a b/c')).toBe('/blog/a%20b%2Fc/')
  })
})

describe('blogPostMetadata', () => {
  it('gives the post its own title, description, canonical address and share image', () => {
    const metadata = blogPostMetadata(summarizeBlogPost(post()))
    expect(metadata.title).toBe('Meet Genesis')
    expect(metadata.description).toBe('The first Kaiju.')
    expect(metadata.alternates?.canonical).toBe('/blog/meet-genesis/')
    expect(metadata.openGraph).toMatchObject({
      type: 'article',
      url: '/blog/meet-genesis/',
      publishedTime: '2026-03-01T00:00:00.000Z',
      modifiedTime: '2026-03-04T10:00:00.000Z',
      authors: ['Jo Bloggs'],
      images: [{ url: 'https://images.ctfassets.net/s/a/genesis.png?w=1200&h=630&fit=fill', width: 1200, height: 630, alt: 'Genesis art' }],
    })
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image' })
  })

  it('uses the site share image when the post has no image', () => {
    const metadata = blogPostMetadata(summarizeBlogPost(post({ featuredImage: undefined })))
    expect(metadata.openGraph).toMatchObject({ images: [{ url: '/images/og-default.jpg', width: 1200, height: 630 }] })
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image', images: ['/images/og-default.jpg'] })
  })

  it('leaves the description unset when the post has none, so the site default applies', () => {
    const metadata = blogPostMetadata(summarizeBlogPost(post({ excerpt: undefined })))
    expect('description' in metadata).toBe(false)
    expect('description' in (metadata.openGraph as object)).toBe(false)
  })
})

describe('blogPostStructuredData', () => {
  it('describes the post without inventing anything', () => {
    const full = blogPostStructuredData(summarizeBlogPost(post()))
    expect(full).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Meet Genesis',
      url: 'https://cryptokaiju.io/blog/meet-genesis/',
      datePublished: '2026-03-01T00:00:00.000Z',
      dateModified: '2026-03-04T10:00:00.000Z',
      author: { '@type': 'Person', name: 'Jo Bloggs' },
      timeRequired: 'PT4M',
      keywords: 'news, genesis',
    })

    const bare = blogPostStructuredData(
      summarizeBlogPost(post({ excerpt: undefined, author: undefined, tags: undefined, readingTime: undefined, featuredImage: undefined }, { updatedAt: undefined }))
    )
    expect(bare.author).toMatchObject({ '@type': 'Organization', name: 'CryptoKaiju' })
    expect(bare.dateModified).toBe('2026-03-01T00:00:00.000Z')
    for (const key of ['description', 'image', 'keywords', 'timeRequired']) expect(bare).not.toHaveProperty(key)
  })

  it('cannot break out of its script element', () => {
    const data = blogPostStructuredData(summarizeBlogPost(post({ title: '</script><script>alert(1)</script>' })))
    const html = createJsonLd(data).__html
    expect(html).not.toContain('</script>')
    expect(html).not.toContain('<')
    expect(JSON.parse(html).headline).toBe('</script><script>alert(1)</script>')
  })
})

describe('buildBlogFeed', () => {
  const builtAt = new Date('2026-03-05T00:00:00Z')

  it('is well-formed RSS with escaped text', () => {
    const feed = buildBlogFeed(
      [summarizeBlogPost(post({ title: 'Tom & Jerry <b>]]></b>', excerpt: 'Ends a CDATA ]]> block & more', slug: 'a&b "c"' }))],
      builtAt
    )
    expect(feed).toContain('<title>Tom &amp; Jerry &lt;b&gt;]]&gt;&lt;/b&gt;</title>')
    expect(feed).toContain('<description>Ends a CDATA ]]&gt; block &amp; more</description>')
    expect(feed).toContain('<link>https://cryptokaiju.io/blog/a%26b%20%22c%22/</link>')
    expect(feed).not.toContain('<![CDATA[')
    // No raw markup characters survive inside any element's text.
    const texts = [...feed.matchAll(/>([^<>]*)</g)].map(match => match[1])
    expect(texts.every(text => !/&(?!amp;|lt;|gt;|quot;|apos;)/.test(text))).toBe(true)
  })

  it('links with a trailing slash, keeps the old identifier, and names the author without claiming an email', () => {
    const feed = buildBlogFeed([summarizeBlogPost(post())], builtAt)
    expect(feed).toContain('<link>https://cryptokaiju.io/blog/meet-genesis/</link>')
    expect(feed).toContain('<guid isPermaLink="false">https://cryptokaiju.io/blog/meet-genesis</guid>')
    expect(feed).toContain('<dc:creator>Jo Bloggs</dc:creator>')
    expect(feed).toContain('xmlns:dc="http://purl.org/dc/elements/1.1/"')
    expect(feed).not.toContain('<author>')
    expect(feed).toContain('<pubDate>Sun, 01 Mar 2026 00:00:00 GMT</pubDate>')
    expect(feed).toContain('<lastBuildDate>Thu, 05 Mar 2026 00:00:00 GMT</lastBuildDate>')
    expect(feed).toContain('<atom:link href="https://cryptokaiju.io/blog/rss/" rel="self"')
  })

  it('leaves out the description of a post that has none', () => {
    const feed = buildBlogFeed([summarizeBlogPost(post({ excerpt: undefined }))], builtAt)
    expect(feed).not.toContain('<description></description>')
    expect(feed.match(/<description>/g)).toHaveLength(1)
  })

  it('removes characters XML does not allow', () => {
    expect(xmlEscape('a\u0000b\u000bc')).toBe('abc')
  })
})

describe('which posts are shown', () => {
  it('shows a post without an excerpt or author', () => {
    expect(isValidBlogPost(post({ excerpt: undefined, author: undefined }))).toBe(true)
  })

  it('says exactly what is wrong with a post that cannot be shown', () => {
    expect(blogPostProblems(post({ title: '', publishDate: 'not a date' }))).toEqual(['title', 'publishDate'])
    expect(blogPostProblems(post({ slug: undefined }))).toEqual(['slug'])
    expect(blogPostProblems(post({ content: { nodeType: 'paragraph' } }))).toEqual(['content'])
    expect(blogPostProblems(null)).toEqual(['fields'])
    expect(blogPostProblems(post())).toEqual([])
  })
})
