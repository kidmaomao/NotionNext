import { useEffect, useRef, useState } from 'react'
import Down from 'remixicon-react/ArrowDownSLineIcon'
import styles from './BlogHome.module.css'

function monthGroups(articles, dateOf) {
  const groups = new Map()
  for (const post of articles) {
    const date = dateOf(post) || ''
    const [year, month] = date.split('-')
    const key = month ? year + '-' + month.padStart(2, '0') : 'unknown'
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        year,
        month: Number(month),
        label: month ? year + ' 年 ' + Number(month) + ' 月' : '未注明日期',
        days: new Map(),
        count: 0
      })
    }
    const group = groups.get(key)
    if (!group.days.has(date)) group.days.set(date, [])
    group.days.get(date).push(post)
    group.count++
  }
  return [...groups.values()]
}

function Timeline({ months, content }) {
  const [active, setActive] = useState(0)
  const rail = useRef(null)
  const jumpPosition = useRef(null)
  const index = Math.min(active, months.length - 1)
  const keys = months.map(group => group.key + ':' + group.count).join(',')
  const years = new Map()
  months.forEach((group, i) => {
    if (!years.has(group.year)) years.set(group.year, [])
    years.get(group.year).push(i)
  })
  useEffect(() => {
    const panel = content.current
    let frame
    // Track the first readable row below the sticky controls, including
    // when adjacent months only have one article each.
    function update() {
      // Near the footer several month buttons can land on the same scroll
      // position. Preserve the selection until the reader actually moves.
      if (jumpPosition.current === window.scrollY) return
      jumpPosition.current = null
      const inset =
        parseFloat(getComputedStyle(panel.firstElementChild).scrollMarginTop) ||
        0
      const target = document.activeElement?.closest('[data-resumed]')
      if (target && panel.contains(target)) {
        const rect = target.getBoundingClientRect()
        if (rect.top >= inset && rect.bottom <= window.innerHeight) {
          setActive(Number(target.closest('[data-index]').dataset.index))
          return
        }
      }
      let current = 0
      for (const section of panel.children) {
        if (section.getBoundingClientRect().top > inset + 38) break
        current = Number(section.dataset.index)
      }
      const atEnd =
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2
      setActive(atEnd ? panel.children.length - 1 : current)
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    function onFocus() {
      jumpPosition.current = null
      schedule()
    }
    // Allow route changes to finish restoring the scroll position and layout.
    schedule()
    panel.addEventListener('focusin', onFocus)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      jumpPosition.current = null
      cancelAnimationFrame(frame)
      panel.removeEventListener('focusin', onFocus)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [content, keys])

  useEffect(() => {
    const nav = rail.current
    const button = nav.querySelector('[aria-current]')
    if (!button || !nav.clientHeight) return
    // Move only the month index. Scrolling the page here would fight the reader.
    nav.scrollTop =
      button.offsetTop - (nav.clientHeight - button.offsetHeight) / 2
  }, [index, keys])

  function jump(i) {
    content.current.children[i]?.scrollIntoView({
      block: 'start',
      behavior: 'instant'
    })
    jumpPosition.current = window.scrollY
    setActive(i)
  }
  return (
    <>
      <nav className={styles.rail} aria-label='文章时间轴' ref={rail}>
        {Array.from(years, ([year, indices]) => (
          <div key={year}>
            {year && <strong>{year}</strong>}
            {indices.map(i => (
              <button
                key={months[i].key}
                type='button'
                aria-label={months[i].label}
                aria-current={index === i ? 'location' : undefined}
                data-distance={Math.abs(i - index)}
                onClick={() => jump(i)}
              >
                {months[i].month ? (
                  <span>
                    {months[i].month}
                    <small>月</small>
                  </span>
                ) : (
                  '未注明日期'
                )}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <label className={styles.monthPicker}>
        <span>时间轴</span>
        <select
          aria-label='选择月份'
          value={index}
          onChange={event => jump(Number(event.target.value))}
        >
          {months.map((group, i) => (
            <option value={i} key={group.key}>
              {group.label}
            </option>
          ))}
        </select>
        <Down size={16} aria-hidden='true' />
      </label>
    </>
  )
}

export default function ArticleTimeline({
  articles,
  compact,
  animate,
  edited,
  dateOf,
  renderEntry,
  searching
}) {
  const content = useRef(null)
  // Keep relevance ranking intact when a query matches across months.
  if (searching)
    return (
      <ul className={styles.results}>
        {articles.map(post => renderEntry(post))}
      </ul>
    )
  if (!articles.length) return null
  const months = monthGroups(articles, dateOf)
  return (
    <>
      <Timeline
        key={compact ? 'text' : 'cards'}
        content={content}
        months={months}
      />
      <div className={styles.months} ref={content}>
        {months.map((group, i) => (
          <div key={group.key} data-index={i} className={styles.month}>
            {compact ? (
              <ul aria-label={group.label}>
                {Array.from(group.days.values(), posts =>
                  posts.map(renderEntry)
                )}
              </ul>
            ) : (
              Array.from(group.days, ([date, posts]) => {
                const label = date ? date.replaceAll('-', '.') : group.label
                return (
                  <div key={date} className={styles.day}>
                    <h2 className={styles.dayLabel}>
                      {date ? (
                        <time dateTime={date}>
                          {edited && '更新于 '}
                          {label}
                        </time>
                      ) : (
                        label
                      )}
                    </h2>
                    <ul
                      aria-label={label}
                      className={animate ? 'journal-topic-grid' : undefined}
                    >
                      {posts.map(renderEntry)}
                    </ul>
                  </div>
                )
              })
            )}
          </div>
        ))}
      </div>
    </>
  )
}
