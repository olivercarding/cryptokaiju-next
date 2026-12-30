// app/blog/page.tsx
import { Metadata } from 'next'
import { Suspense } from 'react'
import BlogPageClient from '@/components/pages/BlogPageClient'
import { getBlogPosts, isValidBlogPost } from '@/lib/contentful'
import { blogSchema, createJsonLd } from '@/lib/structured-data'

// SEO metadata for the blog listing page
export const metadata: Metadata = {
  // The site layout adds " | CryptoKaiju".
  title: 'Blog',
  description: 'Latest news, insights, and stories from the CryptoKaiju universe. Discover the intersection of digital collectibles and physical toys.',
  keywords: ['CryptoKaiju', 'blog', 'digital collectibles', 'NFT', 'blockchain', 'toys'],
  openGraph: {
    title: 'CryptoKaiju Blog',
    description: 'Latest news and insights from CryptoKaiju',
    images: [{ url: '/images/og-default.jpg', width: 1200, height: 630, alt: 'CryptoKaiju' }],
    type: 'website',
    url: '/blog/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CryptoKaiju Blog',
    description: 'Latest news and insights from CryptoKaiju',
    images: ['/images/og-default.jpg'],
  },
  alternates: {
    canonical: '/blog/',
    types: {
      'application/rss+xml': '/blog/rss/',
    },
  },
}

// Loading component for better UX
function BlogLoading() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy">
      <main id="main-content" tabIndex={-1} className="pt-32 pb-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="h-12 bg-white/20 rounded-lg mb-4 animate-pulse max-w-md mx-auto" />
            <div className="h-6 bg-white/20 rounded-lg mb-8 animate-pulse max-w-2xl mx-auto" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-white/10 rounded-3xl overflow-hidden shadow-lg animate-pulse">
                <div className="h-48 bg-white/20" />
                <div className="p-6">
                  <div className="h-4 bg-white/20 rounded mb-3" />
                  <div className="h-6 bg-white/20 rounded mb-3" />
                  <div className="h-4 bg-white/20 rounded mb-4" />
                  <div className="h-4 bg-white/20 rounded w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}

// Refreshed every 5 minutes, like the Kaijudex, so new posts appear without a
// deployment.
export const revalidate = 300

export default async function BlogPage() {
  // If Contentful cannot be read this throws: the build fails, or the last
  // good copy of the page is kept, instead of publishing an empty blog.
  const allPosts = await getBlogPosts(50)
  const posts = allPosts.filter(isValidBlogPost)

  if (posts.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy">
        <main id="main-content" tabIndex={-1} className="pt-32 pb-20 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h1 className="text-4xl font-bold text-white mb-6">No blog posts yet</h1>
            <p className="text-white/80 mb-8">We don't have any blog posts to show right now. Check back soon!</p>
          </div>
        </main>
      </div>
    )
  }

  // Tags across all posts, for the page's stats
  const tags = Array.from(
    new Set(posts.flatMap(post => (Array.isArray(post.fields.tags) ? post.fields.tags.filter(Boolean) : [])))
  )

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={createJsonLd(blogSchema)} />
      <Suspense fallback={<BlogLoading />}>
        <BlogPageClient posts={posts} tags={tags} />
      </Suspense>
    </>
  )
}
