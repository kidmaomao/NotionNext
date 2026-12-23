/** @jest-environment node */
import { createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import handler from '@/pages/api/notion-webhook'
import { fetchGlobalAllData, getCachedPages } from '@/lib/db/SiteDataApi'
import { getCache } from '@vercel/functions'
jest.mock('@/blog.config', () => ({ LANG: 'zh-CN' }))
jest.mock('@/lib/config', () => ({ siteConfig: jest.fn() }))
jest.mock('@/lib/db/SiteDataApi', () => ({
  fetchGlobalAllData: jest.fn(),
  getCachedPages: jest.fn()
}))
jest.mock('@vercel/functions', () => {
  const map = new Map()
  return { getCache: () => map }
})
import {
  validNotionSignature,
  readNotionBody,
  notionId
} from '@/lib/server/notionWebhook'

const id = '12345678-1234-4321-8111-123456789abc'
const previous = { id, type: 'Post', slug: 'article/old', tags: ['tag-a'] }
const next = {
  ...previous,
  slug: 'article/new',
  category: '活动',
  tags: ['tag-b']
}
const event = { id, type: 'page.content_updated', entity: { type: 'page', id } }
const original = process.env.NOTION_WEBHOOK_SECRET
beforeEach(() => {
  getCache().clear()
  jest.clearAllMocks()
  jest.spyOn(console, 'info').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
  process.env.NOTION_WEBHOOK_SECRET = 'fixture'
  getCachedPages.mockResolvedValue([previous])
  fetchGlobalAllData.mockResolvedValue({ allPages: [next] })
})
afterEach(() => {
  jest.restoreAllMocks()
  if (original === undefined) delete process.env.NOTION_WEBHOOK_SECRET
  else process.env.NOTION_WEBHOOK_SECRET = original
})
async function send(diff = {}, opts = {}) {
  const raw = Buffer.from(
    JSON.stringify({ ...event, timestamp: new Date().toISOString(), ...diff })
  )
  const req = Readable.from([raw])
  req.method = opts.method || 'POST'
  req.headers = {
    'x-notion-signature':
      'sha256=' +
      createHmac('sha256', opts.secret || 'fixture')
        .update(raw)
        .digest('hex')
  }
  const res = {
    code: 200,
    setHeader: jest.fn(),
    status(code) {
      this.code = code
      return this
    },
    end() {},
    json(value) {
      this.body = value
    },
    revalidate: jest.fn().mockResolvedValue(undefined)
  }
  if (opts.fail) res.revalidate.mockRejectedValueOnce(new Error('network'))
  await handler(req, res)
  return res
}
it('only accepts signed, recent page notifications and rejects the retired setup flow', async () => {
  expect((await send({}, { method: 'GET' })).code).toBe(405)
  expect((await send({}, { secret: 'bad' })).code).toBe(401)
  expect((await send({ type: 'comment.created' })).code).toBe(204)
  expect((await send({ timestamp: '2020-01-01' })).code).toBe(400)
  expect((await send({ entity: { type: 'page', id: '/admin' } })).code).toBe(
    400
  )
  expect((await send({ command: 'read' }, { secret: 'invalid' })).code).toBe(
    401
  )
  delete process.env.NOTION_WEBHOOK_SECRET
  expect((await send()).code).toBe(503)
  expect(fetchGlobalAllData).not.toHaveBeenCalled()
})
it.each([
  'page.created',
  'page.properties_updated',
  'page.content_updated',
  'page.deleted',
  'page.undeleted',
  'page.moved'
])('accepts %s and deduplicates delivery retries', async type => {
  const res = await send({ type })
  expect(res.code).toBe(200)
  expect(res.revalidate.mock.calls.flat()).toEqual(
    expect.arrayContaining([
      '/zh-CN/article/new',
      '/zh-CN/article/old',
      '/zh-CN',
      '/zh-CN/tag/tag-a',
      '/zh-CN/tag/tag-b'
    ])
  )
  expect(fetchGlobalAllData).toHaveBeenCalledWith(
    expect.objectContaining({ refreshCatalog: true })
  )
  expect((await send({ type })).revalidate).not.toHaveBeenCalled()
  expect(fetchGlobalAllData).toHaveBeenCalledTimes(1)
})
it('asks Notion to retry unavailable data and retries just failed routes', async () => {
  fetchGlobalAllData.mockRejectedValueOnce(new Error('offline'))
  expect((await send()).code).toBe(503)
  const partial = await send({}, { fail: true })
  expect(partial.code).toBe(503)
  const retry = await send()
  expect(retry.code).toBe(200)
  expect(retry.revalidate.mock.calls.flat()).toEqual(['/zh-CN/article/old'])
  expect(fetchGlobalAllData).toHaveBeenCalledTimes(2)
})
it('never generates a guessed UUID for a draft row, but refreshes actual child pages', async () => {
  getCachedPages.mockResolvedValue([])
  fetchGlobalAllData.mockResolvedValue({ allPages: [] })
  expect(
    (await send({ data: { parent: { type: 'data_source' } } })).revalidate
  ).not.toHaveBeenCalled()
  const child = await send({
    id: '11111111111111111111111111111111',
    data: { parent: { type: 'page' } }
  })
  expect(child.revalidate.mock.calls.flat()).toEqual([
    '/zh-CN/' + id.replace(/-/g, '')
  ])
})
const raw = Buffer.from(
  JSON.stringify({
    id,
    type: 'page.content_updated',
    entity: { type: 'page', id }
  })
)
const signature =
  'sha256=' + createHmac('sha256', 'fixture').update(raw).digest('hex')
it('authenticates the exact bytes sent by Notion', async () => {
  const actual = await readNotionBody(
    Readable.from([raw.subarray(0, 8), raw.subarray(8)])
  )
  expect(validNotionSignature(actual, signature, 'fixture')).toBe(true)
  expect(
    validNotionSignature(
      Buffer.concat([raw, Buffer.from(' ')]),
      signature,
      'fixture'
    )
  ).toBe(false)
  for (const value of [undefined, '', signature.slice(1), 'sha256=123']) {
    expect(validNotionSignature(raw, value, 'fixture')).toBe(false)
  }
  expect(validNotionSignature(raw, signature, 'other')).toBe(false)
  expect(validNotionSignature(raw, signature, undefined)).toBe(false)
})
it('accepts compact and dashed ids and bounds incoming event data', async () => {
  expect(notionId(id)).toBe(id.replace(/-/g, ''))
  expect(notionId(id.replace(/-/g, ''))).toBe(notionId(id))
  expect(notionId('../foo')).toBeNull()
  await expect(
    readNotionBody(Readable.from([Buffer.alloc(256 * 1024 + 1)]))
  ).rejects.toThrow('too large')
})
