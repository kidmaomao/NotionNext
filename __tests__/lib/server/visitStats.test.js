/** @jest-environment node */
import { createHash, createHmac } from 'node:crypto'
import handler from '@/pages/api/visit-stats'
import {
  recordArticleView,
  validateArticleVisit
} from '@/lib/server/visitStats'
import {
  readMongoArticleViews,
  recordMongoArticleView
} from '@/lib/server/visitStatsMongo'

jest.mock('@/lib/server/visitStatsMongo', () => ({
  readMongoArticleViews: jest.fn(),
  recordMongoArticleView: jest.fn()
}))

const postId = '3bc5bc0b-8896-8057-bb4a-f741c7687f68'
const visitorId = '11223344-5566-7788-9900-aabbccddeeff'
const normalizedPostId = postId.replaceAll('-', '')
const visit = { postId, visitorId }
const namespace = 'notionnext-article-tests'
const secret = 'secret-for-article-tests'
const savedEnv = { ...process.env }

const makeRes = () => {
  const res = { setHeader: jest.fn(), status: jest.fn(), json: jest.fn() }
  res.status.mockReturnValue(res)
  return res
}
const request = body => ({
  method: 'POST',
  body,
  headers: {
    host: 'www.noginogi.sbs',
    origin: 'https://www.noginogi.sbs',
    'content-type': 'application/json',
    'x-forwarded-for': '192.0.2.1'
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  process.env.NEXT_PUBLIC_ANALYTICS_SELF_HOSTED_ENABLE = 'true'
  process.env.VISIT_STATS_MONGODB_URI = 'mongodb://localhost:27017'
  process.env.VISIT_STATS_NAMESPACE = namespace
  process.env.VISIT_STATS_HASH_SECRET = secret
  delete process.env.VERCEL_ENV
  recordMongoArticleView.mockResolvedValue(8)
  readMongoArticleViews.mockResolvedValue(8)
})

afterEach(() => {
  process.env = { ...savedEnv }
})

test('accepts legacy article payloads and ignores the page path', () => {
  expect(validateArticleVisit({ ...visit, path: '/article/example' })).toEqual({
    postId: normalizedPostId,
    visitorId: visitorId.replaceAll('-', '')
  })
})

test.each([undefined, null, '', 'not-a-post', [postId]])(
  'rejects invalid article ID %p before accessing storage',
  async invalidPostId => {
    const res = makeRes()
    await handler(request({ ...visit, postId: invalidPostId }), res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'invalid_post' })
    expect(recordMongoArticleView).not.toHaveBeenCalled()
  }
)

test('rejects a malformed visitor ID', async () => {
  const res = makeRes()
  await handler(request({ ...visit, visitorId: 'invalid' }), res)
  expect(res.status).toHaveBeenCalledWith(400)
  expect(res.json).toHaveBeenCalledWith({ error: 'invalid_visitor' })
  expect(recordMongoArticleView).not.toHaveBeenCalled()
})

test('uses the existing article counter and deduplication keys', async () => {
  const now = Date.parse('2026-12-04T16:00:01Z')
  await recordArticleView(validateArticleVisit(visit), '192.0.2.1', now)
  const prefix = createHash('sha256')
    .update(namespace)
    .digest('hex')
    .slice(0, 16)
  const hash = value => createHmac('sha256', secret).update(value).digest('hex')
  const visitor = hash('visitor:' + visitorId.replaceAll('-', ''))
  expect(recordMongoArticleView).toHaveBeenCalledWith(
    expect.objectContaining({ prefix }),
    {
      article: prefix + ':article:' + normalizedPostId,
      window: [prefix, '2026-12-05', visitor, hash(normalizedPostId)].join(':')
    },
    visitor,
    hash('network:192.0.2.1'),
    now
  )
})

test('returns the recorded article count and disables caching', async () => {
  const res = makeRes()
  await handler(request(visit), res)
  expect(res.status).toHaveBeenCalledWith(200)
  expect(res.setHeader).toHaveBeenCalledWith(
    'Cache-Control',
    'private, no-store, max-age=0'
  )
  expect(res.json).toHaveBeenCalledWith({
    articleViews: 8,
    postId: normalizedPostId
  })
})

test('blocks cross-site writes before accessing storage', async () => {
  const req = request(visit)
  req.headers.origin = 'https://elsewhere.test'
  const res = makeRes()
  await handler(req, res)
  expect(res.status).toHaveBeenCalledWith(403)
  expect(recordMongoArticleView).not.toHaveBeenCalled()
})

test('rejects non-JSON writes and unsupported methods', async () => {
  const req = request(visit)
  req.headers['content-type'] = 'text/plain'
  const res = makeRes()
  await handler(req, res)
  expect(res.status).toHaveBeenCalledWith(415)
  await handler({ method: 'DELETE', headers: {} }, res)
  expect(res.status).toHaveBeenCalledWith(405)
})

test.each(['preview', 'missing MongoDB URI'])(
  'skips storage for %s until configured',
  async condition => {
    if (condition === 'preview') {
      process.env.VERCEL_ENV = 'preview'
      delete process.env.VISIT_STATS_ALLOW_PREVIEW
    } else {
      delete process.env.VISIT_STATS_MONGODB_URI
    }
    const res = makeRes()
    await handler(request(visit), res)
    expect(res.status).toHaveBeenCalledWith(503)
    expect(recordMongoArticleView).not.toHaveBeenCalled()
  }
)

test('returns rate limits with a retry hint', async () => {
  recordMongoArticleView.mockResolvedValue('rate_limited')
  const res = makeRes()
  await handler(request(visit), res)
  expect(res.status).toHaveBeenCalledWith(429)
  expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '60')
})

test('does not disclose a database connection error', async () => {
  recordMongoArticleView.mockRejectedValue(
    new Error('internal connection error')
  )
  const res = makeRes()
  await handler(request(visit), res)
  expect(res.status).toHaveBeenCalledWith(503)
  expect(res.json).toHaveBeenCalledWith({ error: 'unavailable' })
})

test.each([null, -1, '8'])('rejects invalid backend count %p', async result => {
  recordMongoArticleView.mockResolvedValue(result)
  const res = makeRes()
  await handler(request(visit), res)
  expect(res.status).toHaveBeenCalledWith(503)
})

test('GET retrieves the existing article count without writing', async () => {
  const res = makeRes()
  await handler({ method: 'GET', query: { postId }, headers: {} }, res)
  const prefix = createHash('sha256')
    .update(namespace)
    .digest('hex')
    .slice(0, 16)
  expect(readMongoArticleViews).toHaveBeenCalledWith(
    expect.objectContaining({ prefix }),
    prefix + ':article:' + normalizedPostId
  )
  expect(res.json).toHaveBeenCalledWith({
    articleViews: 8,
    postId: normalizedPostId
  })
  expect(recordMongoArticleView).not.toHaveBeenCalled()
})

test.each([{}, { postId: [postId, postId] }])(
  'GET must identify one article',
  async query => {
    const res = makeRes()
    await handler({ method: 'GET', query, headers: {} }, res)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(readMongoArticleViews).not.toHaveBeenCalled()
  }
)
