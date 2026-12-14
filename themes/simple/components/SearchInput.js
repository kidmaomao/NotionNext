import { useRouter } from 'next/router'
import { searchHref } from '@/lib/site/articleSearch'

export default function SearchInput({
  keyword = '',
  searchContent = false,
  compact = false,
  onSearch,
  onClose
}) {
  const router = useRouter()
  function submit(event) {
    event.preventDefault()
    const { s, scope } = event.currentTarget.elements
    const value = s.value.trim()
    if (!value) return

    router.push(searchHref(value, scope.value === 'content'))
    onSearch?.()
  }
  return (
    <form
      role='search'
      className={`journal-search-form ${compact ? 'journal-nav-search-form' : 'journal-result-search'}`}
      action='/search'
      onSubmit={submit}
      onKeyDown={event => {
        if (event.key === 'Escape') onClose?.()
      }}
    >
      <input
        type='search'
        name='s'
        aria-label='搜索关键词'
        placeholder='输入关键词'
        defaultValue={keyword}
        autoFocus={compact}
        autoComplete='off'
        required
      />
      <select
        name='scope'
        aria-label='搜索范围'
        defaultValue={searchContent ? 'content' : 'title-tags'}
      >
        <option value='title-tags'>仅标题和标签</option>
        <option value='content'>同时搜索正文</option>
      </select>
      <button type='submit'>搜索</button>
    </form>
  )
}
