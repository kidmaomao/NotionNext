import { getCache } from '@vercel/functions'
import { cacheNamespace } from '@/lib/cache/namespace'
import { refreshRelatedPages, revalidatePaths } from '@/lib/server/revalidation'
import {
  notionId,
  pageEvents,
  readNotionBody,
  validNotionSignature
} from '@/lib/server/notionWebhook'

export const config = { api: { bodyParser: false }, maxDuration: 60 }
const deliveries = getCache({ namespace: cacheNamespace + ':notion-events:v1' })
const retryWindow = 48 * 60 * 60

// An empty list marks a completed delivery. A retry can resume a partial
// refresh without losing an old slug or rebuilding already successful pages.
async function saveProgress(id, paths) {
  try {
    await deliveries.set(id, paths, { name: 'notion-event', ttl: retryWindow })
  } catch {
    console.warn('[Notion] Could not save webhook progress')
  }
}

async function refresh(event, res, deadline) {
  const id = notionId(event.id)
  const postId = notionId(event.entity?.id)
  const timestamp = Date.parse(event.timestamp)
  if (!id || !postId || !Number.isFinite(timestamp))
    return res.status(400).end()
  if (Math.abs(Date.now() - timestamp) > retryWindow * 1000) {
    return res.status(400).end()
  }
  let paths
  try {
    paths = await deliveries.get(id)
  } catch {
    console.warn('[Notion] Could not read webhook progress')
  }
  if (!Array.isArray(paths)) {
    const update = await refreshRelatedPages(postId, [], event)
    paths = update.paths
    await saveProgress(id, paths)
  }
  if (!paths.length) {
    console.info('[Notion] No pending routes', event.type)
    return res.json({ ok: true, refreshed: 0 })
  }
  const results = await revalidatePaths(res, paths, 3, deadline)
  const remaining = [
    ...results.filter(item => !item.revalidated).map(item => item.path),
    ...paths.slice(results.length)
  ]
  await saveProgress(id, remaining)
  const refreshed = paths.length - remaining.length
  console.info(
    '[Notion] Signed delivery',
    event.type,
    'refreshed',
    refreshed,
    'pending',
    remaining.length
  )
  if (remaining.length) return res.status(503).json({ ok: false, refreshed })
  return res.json({ ok: true, refreshed })
}

export default async function handler(req, res) {
  const deadline = Date.now() + 45000
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).end()
  }
  const secret = process.env.NOTION_WEBHOOK_SECRET
  if (!secret) return res.status(503).end()
  let event
  try {
    const raw = await readNotionBody(req)
    if (!validNotionSignature(raw, req.headers['x-notion-signature'], secret))
      return res.status(401).end()
    event = JSON.parse(raw.toString())
  } catch {
    return res.status(400).end()
  }
  if (!pageEvents.has(event?.type) || event.entity?.type !== 'page')
    return res.status(204).end()
  try {
    return await refresh(event, res, deadline)
  } catch {
    console.error('[Notion] Refresh failed, request retry', event.type)
    return res.status(503).json({ ok: false })
  }
}
