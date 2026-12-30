// app/blog/rss/route.ts
import { getRecentBlogPosts } from '@/lib/contentful'
import { buildBlogFeed, summarizeBlogPost } from '@/lib/blogSeo'

// Refreshed every 5 minutes, like the blog pages.
export const revalidate = 300

export async function GET() {
  // A failed read throws, so an error response is never stored as the feed.
  const posts = await getRecentBlogPosts(50)

  return new Response(buildBlogFeed(posts.map(summarizeBlogPost)), {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=1200, stale-while-revalidate=600',
    },
  })
}
