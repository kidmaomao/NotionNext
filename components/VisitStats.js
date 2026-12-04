import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import styles from '@/styles/VisitStats.module.css'

const VISITOR_KEY = 'noginogi:visitor:v1'
const CACHE_PREFIX = 'noginogi:article-views:v1:'
const CACHE_TTL = 5 * 60 * 1000
const pending = new Map()
let memoryVisitorId

function isViewCount(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function readCachedCount(postId) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + postId))
    const now = Date.now()
    if (
      entry &&
      Number.isFinite(entry.savedAt) &&
      now >= entry.savedAt &&
      now - entry.savedAt < CACHE_TTL &&
      isViewCount(entry.count)
    )
      return entry.count
  } catch {
    /* 存储被禁用或缓存损坏时，照常向服务端查询。 */
  }
  return null
}

function saveCachedCount(postId, count) {
  try {
    sessionStorage.setItem(
      CACHE_PREFIX + postId,
      JSON.stringify({ savedAt: Date.now(), count })
    )
  } catch {
    /* 缓存只改善显示速度，不参与计数或访客去重。 */
  }
}

function getVisitorId() {
  if (!memoryVisitorId) {
    try {
      memoryVisitorId = localStorage.getItem(VISITOR_KEY)
    } catch {
      /* 浏览器禁止本地存储时，本次会话仍可正常统计。 */
    }
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        memoryVisitorId || ''
      )
    ) {
      memoryVisitorId = crypto.randomUUID()
      try {
        localStorage.setItem(VISITOR_KEY, memoryVisitorId)
      } catch {
        /* 使用会话标识 */
      }
    }
  }
  return memoryVisitorId
}

function recordView(postId) {
  if (pending.has(postId)) return pending.get(postId)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  const promise = fetch('/api/visit-stats', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId, visitorId: getVisitorId() }),
    signal: controller.signal
  })
    .then(async response => {
      if (!response.ok) throw new Error('statistics_unavailable')
      const { articleViews } = await response.json()
      if (!isViewCount(articleViews)) {
        throw new Error('statistics_unavailable')
      }
      return articleViews
    })
    .finally(() => {
      clearTimeout(timeout)
      pending.delete(postId)
    })
  pending.set(postId, promise)
  return promise
}

function FlipNumber({ value }) {
  const formatted = value.toLocaleString('zh-CN')
  const lastValue = useRef(formatted)
  const sequence = useRef(0)
  const [flip, setFlip] = useState({
    previous: formatted,
    current: formatted,
    active: false,
    sequence: 0
  })
  useEffect(() => {
    const previous = lastValue.current
    lastValue.current = formatted
    if (previous === formatted) return
    setFlip({
      previous,
      current: formatted,
      active: true,
      sequence: ++sequence.current
    })
    const timer = setTimeout(
      () => setFlip(state => ({ ...state, active: false })),
      520
    )
    return () => clearTimeout(timer)
  }, [formatted])

  const length = Math.max(flip.previous.length, flip.current.length)
  const previous = flip.previous.padStart(length, ' ')
  const current = flip.current.padStart(length, ' ')
  return (
    <span className={styles.number}>
      <span className='sr-only'>{formatted}</span>
      <span className={styles.digits} aria-hidden='true'>
        {Array.from(current, (digit, index) => {
          const old = previous[index]
          const changed = flip.active && old !== digit
          return (
            <span
              key={`${flip.sequence}:${index}`}
              className={digit === ',' ? styles.separator : styles.digit}
              data-flipping={changed ? 'true' : undefined}
            >
              {changed ? (
                <>
                  <span className={`${styles.half} ${styles.top}`}>
                    <span>{digit}</span>
                  </span>
                  <span
                    className={`${styles.half} ${styles.bottom} ${styles.oldBottom}`}
                  >
                    <span>{old}</span>
                  </span>
                  <span
                    className={`${styles.half} ${styles.top} ${styles.oldTop}`}
                  >
                    <span>{old}</span>
                  </span>
                  <span
                    className={`${styles.half} ${styles.bottom} ${styles.newBottom}`}
                  >
                    <span>{digit}</span>
                  </span>
                </>
              ) : (
                digit
              )}
            </span>
          )
        })}
      </span>
    </span>
  )
}

export function ArticleViewCount({ postId }) {
  const { isReady } = useRouter()
  const [state, setState] = useState(null)

  useEffect(() => {
    if (!isReady || !postId) return
    let cancelled = false
    const cached = readCachedCount(postId)
    setState({
      postId,
      status: cached === null ? 'loading' : 'ready',
      count: cached
    })
    recordView(postId).then(
      count => {
        if (cancelled) return
        saveCachedCount(postId, count)
        setState({ postId, status: 'ready', count })
      },
      () => {
        if (!cancelled) setState({ postId, status: 'error' })
      }
    )
    return () => {
      cancelled = true
    }
  }, [isReady, postId])

  if (!postId) return null
  const current = state?.postId === postId ? state : null
  return (
    <span
      className='font-light mr-2 whitespace-nowrap'
      data-testid='article-view-count'
      aria-live='polite'
    >
      <i className='mr-1 fas fa-eye' aria-hidden='true' />
      {current?.status === 'error' ? (
        '浏览次数暂不可用'
      ) : (
        <>
          浏览{' '}
          {current?.status === 'ready' ? (
            <FlipNumber value={current.count} />
          ) : (
            '…'
          )}{' '}
          次
        </>
      )}
    </span>
  )
}
