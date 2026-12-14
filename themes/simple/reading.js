import { useEffect, useRef, useState } from 'react'

const key = 'nogi.reading.v1'
const empty = { versions: {} }

function load() {
  try {
    const data = JSON.parse(window.localStorage.getItem(key))
    if (data?.versions && typeof data.versions === 'object') return data
  } catch {
    // Private browsing or an old, invalid record.
  }
  return empty
}

function save(data) {
  try {
    window.localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Reading and filtering also work without persistent storage.
  }
}

export function recordArticle(href, edited) {
  const data = load()
  const versions = { ...data.versions, [href]: new Date(edited).getTime() || 0 }
  save({ ...data, versions, lastRead: href, position: href })
}

export function readingState(post, versions) {
  const previous = versions[post.href]
  if (typeof previous !== 'number') return 'unread'
  return post.edited > previous ? 'updated' : 'read'
}

// Secondary listings share read states without advancing the homepage boundary.
export function useReading(feed = []) {
  const [data, setData] = useState(empty)
  const previousHead = useRef()
  const head = feed[0]?.href
  useEffect(() => {
    const current = load()
    // Snapshot the boundary once, even when another tab opens the homepage.
    if (previousHead.current === undefined)
      previousHead.current = current.head || null
    setData(current)
    if (head && current.head !== head) save({ ...current, head })
    const refresh = event => {
      if (!event.key || event.key === key) setData(load())
    }
    window.addEventListener('storage', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [head])

  const added = feed.findIndex(post => post.href === previousHead.current)
  const marker =
    added > 0 ? previousHead.current : data.position || data.lastRead
  return {
    versions: data.versions,
    added: Math.max(added, 0),
    marker: feed.find(post => post.href === marker)
  }
}

// Browsing the index establishes a position, not an article read. Only
// sample the unfiltered grid, after scrolling stops or when leaving the page.
export function useBrowsePosition(list, enabled) {
  useEffect(() => {
    if (!enabled) return
    let timer
    let moved = false
    function remember() {
      clearTimeout(timer)
      if (!moved || !list.current) return
      moved = false
      const rows = list.current
      const target = rows.querySelector('#last-seen')
      // Centering the destination also brings older rows into view. Keep
      // the selected article until the reader scrolls past it.
      const rect = target?.getBoundingClientRect()
      const centered =
        target?.hasAttribute('data-resumed') &&
        rect.top >= 60 &&
        rect.bottom <= window.innerHeight
      if (!centered && rows.getBoundingClientRect().top >= 64) return
      const first = Array.from(rows.querySelectorAll('[data-href]')).find(
        row => {
          const rect = row.getBoundingClientRect()
          return rect.top >= 60 && rect.top < window.innerHeight
        }
      )
      // A jump to the second or third column must not replace its bookmark
      // with the leftmost article in that row.
      const firstInView =
        centered || (target && target.offsetTop === first?.offsetTop)
          ? target
          : first
      const href = firstInView?.dataset.href
      if (!href) return
      const data = load()
      if (data.position !== href) save({ ...data, position: href })
    }
    function onScroll() {
      moved = true
      clearTimeout(timer)
      timer = setTimeout(remember, 180)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', remember)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', remember)
    }
  }, [enabled, list])
}
