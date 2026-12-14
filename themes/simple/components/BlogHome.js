import SmartLink from '@/components/SmartLink'
import { searchTitles, searchHref } from '@/lib/site/articleSearch'
import { useEffect, useRef, useState } from 'react'
import Bookmark from 'remixicon-react/Bookmark3LineIcon'
import Filter from 'remixicon-react/Filter3LineIcon'
import History from 'remixicon-react/HistoryLineIcon'
import { sortSimpleCategories, homepageOrder } from '../homepage'
import { readingState, useReading, useBrowsePosition } from '../reading'
import ArticleList from './ArticleList'
import { editDay } from './BlogItem'
import HomeUpdates from './HomeUpdates'
import { useBookmarks } from './ArticleBookmark'
import { useArticleView, ViewButtons } from './ArticleViewSwitch'
import BlogHomeHeader from './BlogHomeHeader'
import styles from './BlogHome.module.css'

// Restore only the history entry the reader came back to. A fresh visit
// from the site logo starts with the full feed, even in the same tab.
const selectionKey = 'nogi.feed.selection'
function useSelection() {
  const [selection, setSelection] = useState({ query: '', filter: '' })
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(selectionKey))
      if (
        saved?.key &&
        saved.key === window.history.state?.key &&
        typeof saved.query === 'string' &&
        typeof saved.filter === 'string'
      ) {
        setSelection(saved)
      }
    } catch {
      // Storage is optional.
    }
  }, [])
  function select(query, filter) {
    const next = { query, filter, key: window.history.state?.key }
    setSelection(next)
    try {
      sessionStorage.setItem(selectionKey, JSON.stringify(next))
    } catch {
      // Keep this session's controls usable without storage.
    }
  }
  return [selection, select]
}

function Filters({
  active,
  choose,
  categories,
  saved,
  compact,
  onChange,
  marker,
  onResume,
  added,
  children
}) {
  const extra = active === 'unread' || active === 'edited'
  return (
    <header className={styles.heading}>
      <div role='group' aria-label='文章分类' className={styles.tabs}>
        {['', ...categories.map(item => item.name)].map(name => (
          <button
            type='button'
            key={name}
            aria-pressed={active === name}
            onClick={() => choose(name)}
          >
            {name || '全部'}
          </button>
        ))}
      </div>
      {marker ? (
        <a
          className={styles.resume}
          href='#last-seen'
          onClick={onResume}
          aria-label={
            (added > 0 ? '新增 ' + added + ' 篇 · ' : '') +
            '上次看到这里 · ' +
            marker.title
          }
          title={marker.title}
        >
          <History size={16} aria-hidden='true' />
          {added > 0 && (
            <span className={styles.added}>新增 {added} 篇 · </span>
          )}
          上次看到这里<span className={styles.previous}> · {marker.title}</span>
        </a>
      ) : (
        children
      )}
      <div className={styles.utilities}>
        <button
          className={styles.collection}
          type='button'
          onClick={() => choose(active === 'saved' ? '' : 'saved')}
          aria-pressed={active === 'saved'}
          aria-label={'我的收藏，' + saved + ' 篇'}
        >
          <Bookmark size={18} aria-hidden='true' />
          收藏{saved > 0 && <span>{saved}</span>}
        </button>
        <label
          className={styles.filter}
          data-active={extra || undefined}
          title='筛选文章'
        >
          <Filter size={20} aria-hidden='true' />
          <select
            aria-label='筛选文章'
            value={extra ? active : ''}
            onChange={event => choose(event.target.value)}
          >
            <option value=''>全部文章</option>
            <option value='unread'>只看未读</option>
            <option value='edited'>最近更新</option>
          </select>
        </label>
        <ViewButtons textView={compact} onViewChange={onChange} />
      </div>
    </header>
  )
}

export default function BlogHome(props) {
  const { feed, latestMoment } = props.homeSections
  const [{ query, filter }, select] = useSelection()
  const [compact, changeDensity] = useArticleView()
  const { versions, marker: readingMarker, added } = useReading(feed)
  const [resumed, setResumed] = useState(null)
  // A scroll in another tab must not move the highlight after a jump.
  const marker =
    (resumed && feed.find(post => post.href === resumed)) || readingMarker
  const bookmarks = useBookmarks()
  const list = useRef(null)
  const grid = useRef(null)
  const term = query.trim()
  const all = !term && !filter
  useBrowsePosition(grid, all)
  const categories = sortSimpleCategories(
    Array.from(new Set(feed.map(post => post.category)), name => ({ name })),
    homepageOrder
  )
  const matches = searchTitles(feed, term)
  const status = post => readingState(post, versions)
  let articles = matches
  if (filter === 'edited') {
    articles = matches
      .filter(
        post =>
          status(post) === 'updated' ||
          (post.date && post.edited && editDay(post) > post.date)
      )
      .sort((a, b) => b.edited - a.edited)
  } else if (filter === 'unread') {
    articles = matches.filter(post => status(post) !== 'read')
  } else if (filter === 'saved') {
    articles = matches.filter(bookmarks.has)
  } else if (filter) {
    articles = matches.filter(post => post.category === filter)
  }
  const saved = feed.filter(bookmarks.has).length
  const selected = {
    unread: '只看未读',
    edited: '最近更新',
    saved: '我的收藏'
  }[filter]
  function resume(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const target = grid.current?.querySelector('#last-seen')
    if (!target) return
    event.preventDefault()
    setResumed(marker.href)
    target.querySelector('a')?.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  function search(value) {
    if (value === query) return
    // A search started far down the feed needs to expose its first result
    // once. Never move a visible toolbar on typing, clearing or submitting.
    if (!term && value.trim() && list.current.getBoundingClientRect().top < 0) {
      list.current.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    select(value, filter === 'saved' ? filter : '')
  }
  function choose(value) {
    select(query, value)
  }
  return (
    <>
      <BlogHomeHeader {...props} query={query} onSearch={search} />
      <main className={styles.main}>
        <HomeUpdates note={latestMoment} notice={props.notice} />
        <section
          className={styles.feed}
          ref={list}
          id='articles'
          aria-label='文章'
        >
          <Filters
            active={filter}
            choose={choose}
            categories={categories}
            saved={saved}
            marker={all && marker}
            onResume={resume}
            added={added}
            compact={compact}
            onChange={changeDensity}
          >
            {term || selected ? (
              <div className={styles.actions}>
                <span aria-live='polite'>
                  {selected || filter || '搜索结果'} · {articles.length} 篇
                </span>
                <div className={styles.actionLinks}>
                  {selected && (
                    <button type='button' onClick={() => choose('')}>
                      取消筛选
                    </button>
                  )}
                  {term && (
                    <>
                      <button type='button' onClick={() => search('')}>
                        清空搜索
                      </button>
                      <SmartLink href={searchHref(term, true)} prefetch={false}>
                        同时搜索正文 →
                      </SmartLink>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <span className={styles.total}>共 {articles.length} 篇文章</span>
            )}
          </Filters>
          {bookmarks.temporary && (
            <p role='status'>浏览器未能保存，收藏仅在本页有效。</p>
          )}
          <ArticleList
            articles={articles}
            compact={compact}
            keyword={term}
            marker={all && marker}
            resumed={resumed}
            bookmarks={bookmarks}
            versions={versions}
            edited={filter === 'edited'}
            grid={grid}
          />
          {!articles.length && (
            <div className={styles.empty}>
              <p>
                {filter === 'saved' && !saved
                  ? '点文章的书签，就能在这里找到它。'
                  : filter === 'unread' && !term
                    ? '这里的文章都读过了。'
                    : '没有符合条件的文章。'}
              </p>
              <button type='button' onClick={() => select('', '')}>
                查看全部文章
              </button>
            </div>
          )}
        </section>
      </main>
    </>
  )
}
