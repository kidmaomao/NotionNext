import { useEffect, useState } from 'react'
import Bookmark from 'remixicon-react/Bookmark3LineIcon'
import Saved from 'remixicon-react/Bookmark3FillIcon'
import styles from './BlogHome.module.css'

const key = 'nogi.bookmarks.v1'
const identity = post => post.id?.replaceAll('-', '') || post.href

function loadBookmarks() {
  try {
    const ids = JSON.parse(window.localStorage.getItem(key))
    return new Set(
      Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
    )
  } catch {
    return new Set()
  }
}

// One subscription per list, shared by all its buttons.
export function useBookmarks() {
  const [saved, setSaved] = useState(() => new Set())
  const [temporary, setTemporary] = useState(false)
  useEffect(() => {
    const refresh = event => {
      if (event?.key && event.key !== key) return
      setSaved(loadBookmarks())
    }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  function toggle(post) {
    const next = new Set(saved)
    const id = identity(post)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSaved(next)
    try {
      window.localStorage.setItem(key, JSON.stringify([...next]))
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }

  return { has: post => saved.has(identity(post)), toggle, temporary }
}

export function BookmarkButton({ post, bookmarks, detail = false }) {
  const saved = bookmarks.has(post)
  const Icon = saved ? Saved : Bookmark
  const action = saved ? '取消收藏' : '收藏文章'
  return (
    <button
      className={detail ? styles.detailBookmark : styles.bookmark}
      type='button'
      title={action}
      aria-label={action + ' ' + post.title}
      aria-pressed={saved}
      onClick={() => bookmarks.toggle(post)}
    >
      <Icon aria-hidden='true' size={detail ? 16 : 18} />
      {detail && (saved ? '已收藏' : '收藏文章')}
    </button>
  )
}

export default function ArticleBookmark({ post }) {
  const bookmarks = useBookmarks()
  return (
    <>
      <BookmarkButton post={post} bookmarks={bookmarks} detail />
      {bookmarks.temporary && (
        <span role='status'>浏览器未能保存，收藏仅在本页有效。</span>
      )}
    </>
  )
}
