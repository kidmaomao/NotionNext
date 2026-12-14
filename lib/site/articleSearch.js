export function searchKeyword(value) {
  const keyword = Array.isArray(value) ? value[0] : value
  return typeof keyword === 'string' ? keyword.trim() : ''
}

export function searchableArticles(pages = []) {
  return pages.filter(
    page => page.type === 'Post' && page.status === 'Published'
  )
}

export function matchesTitleOrTag(post, term) {
  return matchRank(post, term.toLowerCase()) > 0
}

function matchRank(post, query) {
  const title = (post.title || '').toLowerCase()
  const aliases = [query]
  if (query.includes('布本')) aliases.push(query.replaceAll('布本', '布里列赫'))
  if (query.includes('布里列赫'))
    aliases.push(query.replaceAll('布里列赫', '布本'))
  if (aliases.includes(title)) return 4
  if (aliases.some(term => title.startsWith(term))) return 3
  if (aliases.some(term => title.includes(term))) return 2
  return [post.tags]
    .flat()
    .some(
      tag =>
        typeof tag === 'string' &&
        aliases.some(term => tag.toLowerCase().includes(term))
    )
    ? 1
    : 0
}

export function searchTitles(posts, term) {
  const query = term.trim().toLowerCase()
  if (!query) return posts
  return posts
    .map(post => ({ post, rank: matchRank(post, query) }))
    .filter(item => item.rank)
    .sort((a, b) => b.rank - a.rank)
    .map(item => item.post)
}

export function searchHref(value, content = false) {
  const segment = /^\.{1,2}$/.test(value)
    ? `%20${value}`
    : encodeURIComponent(value)
  return `/search/${segment}${content ? '/content' : ''}`
}
