// src/app/api/health/route.ts
// For uptime monitoring: 200 when every dependency answers, 503 when one does
// not. The body names each dependency and its state and nothing else.

import { NextRequest, NextResponse } from 'next/server'
import { getHealthReport } from '@/lib/server/health'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }

  if (isRateLimited(`health:${getClientKey(request.headers)}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers })
  }

  const report = await getHealthReport()
  return NextResponse.json(report, { status: report.status === 'ok' ? 200 : 503, headers })
}
