/** @type {import('next').NextConfig} */
const nextConfig = {
  trailingSlash: true,
  
  // Image optimization with improved IPFS and OpenSea support
  images: {
    remotePatterns: [
      // Contentful images
      {
        protocol: 'https',
        hostname: 'images.ctfassets.net',
        port: '',
        pathname: '/**',
      },
      // FIXED: OpenSea domains - Added missing i2.seadn.io and other variants
      {
        protocol: 'https',
        hostname: 'i.seadn.io',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i2.seadn.io', // ADDED: This was missing and causing 400 errors
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'openseauserdata.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'storage.opensea.io', // ADDED: Another OpenSea domain
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
      // IPFS gateways - UPDATED with reliable options (your primary first)
      {
        protocol: 'https',
        hostname: 'cryptokaiju.mypinata.cloud', // Your primary - most important
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'gateway.pinata.cloud',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'ipfs.io',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'dweb.link',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'gateway.ipfs.io',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'nftstorage.link',
        port: '',
        pathname: '/**',
      },
      // Additional OpenSea domains (cleanup)
      {
        protocol: 'https',
        hostname: 'assets.opensea.io',
        port: '',
        pathname: '/**',
      }
    ],
    // SVGs are allowed only together with the sandboxing policy and the
    // attachment disposition below, so an SVG can never run script on our origin.
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    formats: ['image/webp'],
    contentDispositionType: 'attachment',
    // Add unoptimized flag for development debugging
    unoptimized: process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_DEBUG_IMAGES === 'true',
  },
  
  // Response headers. The API routes set their own caching and are
  // same-origin only, so no cross-origin (CORS) headers are sent.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(), browsing-topics=()' },
        ],
      },
      {
        source: '/_next/image/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, s-maxage=86400' },
        ],
      },
      {
        source: '/images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ]
  },
  
  // ENHANCED: Improved webpack configuration with better error handling
  webpack: (config, { isServer, dev }) => {
    // Handle Node.js modules that don't work in the browser
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        url: false,
        zlib: false,
        http: false,
        https: false,
        assert: false,
        os: false,
        path: false,
        util: false,
        buffer: false,
        events: false,
        querystring: false,
      }
    }

    // ENHANCED: Ignore problematic modules and warnings (including BigInt serialization)
    config.ignoreWarnings = [
      { module: /node_modules\/pino\/lib\/tools\.js/ },
      { module: /node_modules\/pino-pretty/ },
      /Failed to parse source map/,
      /Critical dependency: the request of a dependency is an expression/,
      /Do not know how to serialize a BigInt/, // ADDED: Ignore BigInt warnings if they persist
    ]
    
    // Add optimization for production builds
    if (!dev) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          ...config.optimization.splitChunks,
          cacheGroups: {
            ...config.optimization.splitChunks.cacheGroups,
            vendor: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              chunks: 'all',
            },
          },
        },
      }
    }
    
    return config
  },
  
  // TypeScript configuration
  typescript: {
    ignoreBuildErrors: false,
  },
  
  // ESLint configuration
  eslint: {
    ignoreDuringBuilds: false,
  },

  // Experimental features to help with Web3 compatibility
  experimental: {
    esmExternals: 'loose',
    // ADDED: Better handling of large pages (useful for NFT collections)
    largePageDataBytes: 128 * 1024, // 128KB
  },

  // Add redirects for legacy routes (already in vercel.json but good to have here too)
  async redirects() {
    return [
      {
        source: '/shop/:path*',
        destination: '/kaijudex',
        permanent: true,
      },
      {
        source: '/my-account/:path*',
        destination: '/my-kaiju',
        permanent: true,
      },
    ]
  },

  // Improve performance
  compress: true,
  poweredByHeader: false,
  
  // Environment variables
  env: {
    CUSTOM_KEY: process.env.CUSTOM_KEY,
  },
}

module.exports = nextConfig