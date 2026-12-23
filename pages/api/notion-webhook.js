import { getCache } from '@vercel/functions'
import { timingSafeEqual } from 'node:crypto'
import {
  notionId,
  pageEvents,
  readNotionBody,
  validNotionSignature
} from '@/lib/server/notionWebhook'

export const config = { api: { bodyParser: false } }
const cache = getCache({ namespace: 'nogi-notion-verification-v1' })
const ttl = 600

// Temporary receiver for Notion's one-time challenge. This deployment has no
// rights to revalidate pages. Remove the receiver at the production cutover.
export default async function setup(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const key = process.env.NOTION_WEBHOOK_SETUP_KEY
  if (req.method !== 'POST' || !key) return res.status(404).end()
  let raw, body
  try {
    raw = await readNotionBody(req)
    body = JSON.parse(raw.toString())
  } catch {
    return res.status(400).end()
  }

  const auth = Buffer.from(req.headers.authorization || '')
  const expected = Buffer.from('Bearer ' + key)
  if (auth.length === expected.length && timingSafeEqual(auth, expected)) {
    if (body?.command === 'arm') {
      await cache.delete('challenge')
      await cache.set('armed', true, { ttl: 300 })
      return res.json({ armed: !!(await cache.get('armed')) })
    }
    if (body?.command === 'read') {
      const token = await cache.get('challenge')
      if (!token) return res.status(404).end()
      return res.json({ token })
    }
    if (body?.command === 'listen') {
      const token = await cache.get('challenge')
      if (!token || token !== body.token) return res.status(409).end()
      await cache.set('listener', token, { ttl: 1200 })
      await cache.delete('challenge')
      return res.json({ listening: true })
    }
    if (body?.command === 'events' && notionId(body.id)) {
      const id = notionId(body.id)
      const types = await Promise.all(
        [...pageEvents].map(async type =>
          (await cache.get(id + type)) ? type : null
        )
      )
      return res.json({ received: types.filter(Boolean) })
    }
    if (body?.command === 'close') {
      for (const key of ['armed', 'challenge', 'listener'])
        await cache.delete(key)
      return res.json({ closed: true })
    }
    return res.status(400).end()
  }
  const token = body?.verification_token
  if (
    typeof token === 'string' &&
    /^secret_[a-z0-9_-]{20,240}$/i.test(token) &&
    (await cache.get('armed'))
  ) {
    await cache.set('challenge', token, { ttl })
    await cache.delete('armed')
    return res.json({ ok: true })
  }
  const secret = await cache.get('listener')
  if (
    typeof secret !== 'string' ||
    !validNotionSignature(raw, req.headers['x-notion-signature'], secret)
  )
    return res.status(401).end()
  const id = notionId(body?.entity?.id)
  if (id && body?.entity?.type === 'page' && pageEvents.has(body.type)) {
    await cache.set(id + body.type, true, { ttl })
    console.info('[Notion] verified test delivery', body.type)
  }
  return res.json({ ok: true })
}
