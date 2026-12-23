/** @jest-environment node */
import { getCache } from '@vercel/functions'
import {
  catalogEnabled,
  expireCatalog,
  sharedCatalog,
  readCachedCatalog
} from '@/lib/cache/vercel_cache'
import { needsFreshData } from '@/lib/cache/fresh'

jest.mock('@/lib/cache/namespace', () => ({
  cacheNamespace: 'notionnext:fixture'
}))
jest.mock('@vercel/functions', () => {
  const store = new Map()
  const api = {
    get: jest.fn(key => {
      const item = store.get(key)
      return item?.until > Date.now() ? item.value : null
    }),
    set: jest.fn((key, value, options) =>
      store.set(key, {
        value,
        until: Date.now() + options.ttl * 1000,
        tags: options.tags
      })
    ),
    expireTag: jest.fn(tag => {
      for (const [key, item] of store)
        if (item.tags?.includes(tag)) store.delete(key)
    }),
    store
  }
  return { getCache: () => api }
})
const cache = getCache()
const data = title => ({
  allPages: [{ title }],
  NOTION_CONFIG: { THEME: 'simple' }
})
const key = 'global_data_v2_zh-CN_fixture'
beforeEach(() => {
  jest.clearAllMocks()
  cache.store.clear()
})
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('uses Vercel runtime only and respects build, export and explicit opt-outs', () => {
  const saved = process.env
  try {
    process.env = { VERCEL: '1', VERCEL_ENV: 'production' }
    expect(catalogEnabled()).toBe(true)
    for (const env of [
      { VERCEL_ENV: 'development' },
      { EXPORT: 'true' },
      { npm_lifecycle_event: 'build' },
      { ENABLE_CACHE: 'false' },
      { NOTION_CATALOG_CACHE: 'false' }
    ]) {
      process.env = { VERCEL: '1', VERCEL_ENV: 'production', ...env }
      expect(catalogEnabled()).toBe(false)
    }
  } finally {
    process.env = saved
  }
})

it('isolates languages, compresses once, deduplicates concurrent work and refetches at five minutes', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
  const load = jest.fn(() => {
    expect(needsFreshData('site_v2_fixture')).toBe(true)
    expect(needsFreshData('page_block_root')).toBe(true)
    expect(needsFreshData('ai_summary_post')).toBe(false)
    return data('初稿')
  })
  const batch = await Promise.all(
    Array.from({ length: 10 }, () => sharedCatalog(key, load))
  )
  expect(load).toHaveBeenCalledTimes(1)
  expect(needsFreshData('site_v2_fixture')).toBe(false)
  expect(cache.set).toHaveBeenCalledWith(
    expect.any(String),
    expect.any(String),
    expect.objectContaining({
      ttl: 300,
      tags: [expect.stringContaining('fixture')]
    })
  )
  batch[0].allPages[0].title = '客户端编辑'
  jest.advanceTimersByTime(299000)
  expect(await sharedCatalog(key, load)).toEqual(data('初稿'))
  expect(await readCachedCatalog(key + '-en')).toBeNull()
  expect(load).toHaveBeenCalledTimes(1)
  jest.advanceTimersByTime(1000)
  await sharedCatalog(key, load)
  expect(load).toHaveBeenCalledTimes(2)
})

it('retains just routes for cold edits, never article data or passwords', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
  await sharedCatalog(key, () => ({
    allPages: [
      {
        id: 'id',
        slug: 'article/old',
        password: 'private',
        title: 'not public',
        blockMap: {}
      }
    ]
  }))
  jest.advanceTimersByTime(301000)
  const old = await readCachedCatalog(key)
  expect(JSON.parse(JSON.stringify(old))).toEqual({
    allPages: [{ id: 'id', slug: 'article/old' }]
  })
  expect(await sharedCatalog(key, () => data('fresh'))).toEqual(data('fresh'))
  await expireCatalog()
  expect(await readCachedCatalog(key)).toBeNull()
})

it('stops reusing the catalog when a scheduled publication becomes due', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
  await sharedCatalog(key, () => ({
    ...data('旧文'),
    __nextPublication: Date.now() + 60000
  }))
  jest.advanceTimersByTime(60000)
  expect(await sharedCatalog(key, () => data('新文'))).toEqual(data('新文'))
})

it('does not revive a stale request that finished after a publish', async () => {
  let finish, started
  const loading = new Promise(resolve => {
    started = resolve
  })
  const delayed = sharedCatalog(
    key,
    () =>
      new Promise(resolve => {
        finish = resolve
        started()
      })
  )
  await loading
  await expireCatalog()
  await sharedCatalog(key, () => data('新文'))
  finish(data('旧文'))
  await delayed
  expect(await readCachedCatalog(key)).toEqual(data('新文'))
})

it('never stores Notion failure placeholders and does not retry a failing loader', async () => {
  await expect(
    sharedCatalog(key, () => ({
      ...data('fail'),
      __notionDataUnavailable: true
    }))
  ).rejects.toThrow('unavailable')
  const load = jest.fn().mockRejectedValue(new Error('offline'))
  await expect(sharedCatalog(key, load)).rejects.toThrow('offline')
  expect(load).toHaveBeenCalledTimes(1)
  expect(cache.set).not.toHaveBeenCalled()
  expect(await sharedCatalog(key, () => data('恢复'))).toEqual(data('恢复'))
})

it('serves fresh data through read, decompression and write failures', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  const load = jest.fn(() => data('ok'))
  cache.get.mockRejectedValueOnce(new Error('read'))
  expect(await sharedCatalog(key, load)).toEqual(data('ok'))
  cache.get.mockResolvedValueOnce(null).mockResolvedValueOnce('bad gzip')
  cache.set.mockRejectedValueOnce(new Error('write'))
  expect(await sharedCatalog(key, load)).toEqual(data('ok'))
  expect(load).toHaveBeenCalledTimes(2)
})
