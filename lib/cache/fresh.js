import { AsyncLocalStorage } from 'async_hooks'

// Keep a catalog miss or explicit edit from reusing a stale nested site/block
// cache. Concurrent requests outside this load keep using their own settings.
const fresh = new AsyncLocalStorage()

export const withFreshData = load => fresh.run(true, load)
export const needsFreshData = key =>
  fresh.getStore() === true && /^(site_|page_block_)/.test(key)
