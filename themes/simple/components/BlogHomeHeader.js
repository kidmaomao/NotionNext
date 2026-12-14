import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import Close from 'remixicon-react/CloseCircleFillIcon'
import Search from 'remixicon-react/SearchLineIcon'
import { MenuList } from './MenuList'
import NavModeButton from './NavModeButton'
import styles from './BlogHome.module.css'

const NogiWikiWidget = dynamic(() => import('@/components/NogiWikiWidget'), {
  ssr: false
})

export default function BlogHomeHeader({
  customMenu,
  customNav,
  query,
  onSearch
}) {
  const input = useRef(null)
  const composing = useRef(false)
  const [draft, setDraft] = useState(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const hero = document.querySelector('.simple-home-header')
    if (!hero || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(([entry]) => {
      setStuck(!entry.isIntersecting)
    })
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function shortcut(event) {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing ||
        event.target.isContentEditable ||
        event.target.closest('input,select,textarea,dialog,[role="dialog"]')
      )
        return
      event.preventDefault()
      input.current.focus({ preventScroll: true })
      input.current.select()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <div className={styles.navigation} data-stuck={stuck || undefined}>
      <nav aria-label='网站导航' className='journal-nav'>
        <MenuList customNav={customNav} customMenu={customMenu} />
        <form
          className={styles.search}
          role='search'
          action='/search'
          onSubmit={event => {
            event.preventDefault()
            if (!composing.current) input.current.blur()
          }}
        >
          <Search size={18} aria-hidden='true' />
          <input
            type='search'
            name='s'
            ref={input}
            aria-label='搜索标题或标签'
            placeholder='搜文章、标签或简称'
            autoComplete='off'
            value={draft ?? query}
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={event => {
              composing.current = false
              setDraft(null)
              onSearch(event.currentTarget.value)
            }}
            onChange={event => {
              if (composing.current) setDraft(event.target.value)
              else onSearch(event.target.value)
            }}
            onKeyDown={event => {
              if (composing.current || event.nativeEvent.isComposing) return
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                onSearch('')
                input.current.blur()
              }
            }}
          />
          {query ? (
            <button
              type='button'
              aria-label='清除关键词'
              onClick={() => {
                onSearch('')
                input.current.focus({ preventScroll: true })
              }}
            >
              <Close size={17} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </form>
        <NavModeButton />
      </nav>
      <NogiWikiWidget docked />
    </div>
  )
}
