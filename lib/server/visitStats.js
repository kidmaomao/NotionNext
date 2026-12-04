import { createHash, createHmac } from 'node:crypto'
import {
  readMongoArticleViews,
  recordMongoArticleView
} from './visitStatsMongo.js'

const UUID =
  /^[a-f0-9]{8}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{12}$/i
export class VisitStatsError extends Error {
  constructor(code, status = 503) {
    super(code)
    this.code = code
    this.status = status
  }
}

export function normalizePostId(value) {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new VisitStatsError('invalid_post', 400)
  }
  return value.replaceAll('-', '').toLowerCase()
}

export function validateArticleVisit(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new VisitStatsError('invalid_visit', 400)
  }
  if (typeof value.visitorId !== 'string' || !UUID.test(value.visitorId)) {
    throw new VisitStatsError('invalid_visitor', 400)
  }
  return {
    postId: normalizePostId(value.postId),
    visitorId: value.visitorId.replaceAll('-', '').toLowerCase()
  }
}

export function isSameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  try {
    const origin = new URL(req.headers.origin)
    const configured = process.env.NEXT_PUBLIC_LINK
      ? new URL(process.env.NEXT_PUBLIC_LINK).origin
      : ''
    return (
      ['http:', 'https:'].includes(origin.protocol) &&
      (origin.host === req.headers.host || origin.origin === configured)
    )
  } catch {
    return false
  }
}

function getVisitStatsConfig() {
  if (
    process.env.NEXT_PUBLIC_ANALYTICS_SELF_HOSTED_ENABLE !== 'true' ||
    (process.env.VERCEL_ENV === 'preview' &&
      process.env.VISIT_STATS_ALLOW_PREVIEW !== 'true')
  ) {
    throw new VisitStatsError('not_configured')
  }
  const uri = process.env.VISIT_STATS_MONGODB_URI
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri))
    throw new VisitStatsError('not_configured')
  const database =
    process.env.VISIT_STATS_MONGODB_DATABASE || 'notionnext_visits'
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(database))
    throw new VisitStatsError('not_configured')
  const namespace = process.env.VISIT_STATS_NAMESPACE || 'noginogi:visits:v1'
  const prefix = createHash('sha256')
    .update(namespace)
    .digest('hex')
    .slice(0, 16)
  return {
    uri,
    database,
    prefix,
    secret: process.env.VISIT_STATS_HASH_SECRET || uri
  }
}

function articleCounterId(config, postId) {
  return `${config.prefix}:article:${postId}`
}

function formatCount(articleViews, postId) {
  if (articleViews === 'rate_limited')
    throw new VisitStatsError('rate_limited', 429)
  if (!Number.isSafeInteger(articleViews) || articleViews < 0) {
    throw new VisitStatsError('unavailable')
  }
  return { articleViews, postId }
}

export async function recordArticleView(visit, ip, now = Date.now()) {
  const config = getVisitStatsConfig()
  const hash = value =>
    createHmac('sha256', config.secret).update(value).digest('hex')
  const visitor = hash(`visitor:${visit.visitorId}`)
  const network = hash(`network:${ip || visit.visitorId}`)
  const day = new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const ids = {
    article: articleCounterId(config, visit.postId),
    window: `${config.prefix}:${day}:${visitor}:${hash(visit.postId)}`
  }
  const count = await recordMongoArticleView(config, ids, visitor, network, now)
  return formatCount(count, visit.postId)
}

export async function readArticleViewCount(postId) {
  const config = getVisitStatsConfig()
  const count = await readMongoArticleViews(
    config,
    articleCounterId(config, postId)
  )
  return formatCount(count, postId)
}
