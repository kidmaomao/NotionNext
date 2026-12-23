import { getCache } from '@vercel/functions'
import { randomUUID } from 'crypto'
import { promisify } from 'util'
import { gzip, gunzip } from 'zlib'
import { cacheNamespace } from './namespace'
import { withFreshData } from './fresh'

const compress = promisify(gzip)
const decompress = promisify(gunzip)
const tag = cacheNamespace + ':catalog:v1'
const cache = getCache({ namespace: tag })
const pending = new Map()
const ttl = 300
const routeTtl = 86400

export function catalogEnabled() {
  const env = process.env
  if (
    env.EXPORT === 'true' ||
    ['build', 'export'].includes(env.npm_lifecycle_event) ||
    env.NEXT_PHASE === 'phase-production-build' ||
    ['false', '0'].includes(env.ENABLE_CACHE)
  )
    return false
  return (
    env.NOTION_CATALOG_CACHE === 'true' ||
    (env.NOTION_CATALOG_CACHE !== 'false' &&
      env.VERCEL === '1' &&
      ['preview', 'production'].includes(env.VERCEL_ENV))
  )
}

// A load started before a publish may finish after invalidation. Its old key
// remains unreachable even if it completes after the new catalog is cached.
export async function expireCatalog() {
  await cache.expireTag(tag)
  await cache.set('generation', randomUUID(), {
    name: 'catalog-generation',
    ttl: 86400
  })
  pending.clear()
}

function valid(data) {
  return Array.isArray(data?.allPages) && !data.__notionDataUnavailable
}

// Keep only routing fields for a day. This lets an edit retire the previous
// slug and tag routes even when the five-minute catalog has expired.
async function saveRoutingInfo(key, pages) {
  const routes = pages
    .filter(page => page?.id && page.slug && !page.type?.includes('Menu'))
    .map(({ id, slug, href, type, category, tags }) => ({
      id,
      slug,
      href,
      type,
      category,
      tags
    }))
  if (routes.length && Buffer.byteLength(JSON.stringify(routes)) < 1_900_000) {
    await cache.set(key + ':routes', routes, {
      name: 'notion-previous-routes',
      ttl: routeTtl,
      tags: [tag]
    })
  }
}

async function readOrLoad(key, load) {
  let storageKey
  try {
    const generation = await cache.get('generation')
    const version = typeof generation === 'string' ? generation : 'initial'
    storageKey = version + ':' + key
    const entry = await cache.get(storageKey)
    if (typeof entry === 'string') {
      const json = await decompress(Buffer.from(entry, 'base64'))
      const data = JSON.parse(json.toString())
      if (
        valid(data) &&
        (!data.__nextPublication || data.__nextPublication > Date.now())
      )
        return data
    }
  } catch {
    console.warn('[Catalog] Shared cache read failed')
  }
  if (!load) {
    if (!storageKey) return null
    try {
      const pages = await cache.get(storageKey + ':routes')
      return Array.isArray(pages) ? { allPages: pages } : null
    } catch {
      return null
    }
  }

  const data = await withFreshData(load)
  if (!valid(data)) throw new Error('Site catalog is temporarily unavailable')
  if (storageKey) {
    try {
      const encoded = (
        await compress(JSON.stringify(data), { level: 3 })
      ).toString('base64')
      if (encoded.length < 1_990_000) {
        await cache.set(storageKey, encoded, {
          ttl,
          tags: [tag],
          name: 'notion-catalog'
        })
      }
      await saveRoutingInfo(storageKey, data.allPages)
    } catch {
      console.warn('[Catalog] Shared cache write failed')
    }
  }
  return data
}

export function readCachedCatalog(key) {
  return readOrLoad(key, null)
}

export async function sharedCatalog(key, load) {
  if (pending.has(key)) return pending.get(key)
  const result = readOrLoad(key, load)
  pending.set(key, result)
  try {
    return await result
  } finally {
    if (pending.get(key) === result) pending.delete(key)
  }
}
