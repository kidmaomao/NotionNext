import { siteConfig } from '@/lib/config'
import { useState } from 'react'
import { useSimpleGlobal } from '..'
import { MenuList } from './MenuList'
import NavModeButton from './NavModeButton'
import styles from './BlogHome.module.css'
import SearchInput from './SearchInput'

export default function NavBar(props) {
  const [searching, setSearching] = useState(false)
  const { searchModal } = useSimpleGlobal()
  const closeSearch = () => setSearching(false)
  const nav = (
    <nav aria-label='网站导航' className='journal-nav'>
      {searching ? (
        <SearchInput
          compact
          searchContent={props.searchContent}
          onSearch={closeSearch}
          onClose={closeSearch}
        />
      ) : (
        <MenuList {...props} />
      )}
      <button
        type='button'
        className='journal-nav-search'
        aria-label={searching ? '关闭搜索' : '搜索文章'}
        onClick={() =>
          siteConfig('ALGOLIA_APP_ID')
            ? searchModal.current?.openSearch()
            : setSearching(!searching)
        }
      >
        <i
          aria-hidden='true'
          className={searching ? 'fas fa-times' : 'fas fa-search'}
        />
      </button>
      <NavModeButton />
    </nav>
  )
  return props.navWidget ? (
    <div className={styles.listNavigation}>
      {nav}
      {props.navWidget}
    </div>
  ) : (
    nav
  )
}
