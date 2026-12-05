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
  return [post.title, post.tags]
    .flat()
    .some(text => typeof text === 'string' && text.toLowerCase().includes(term))
}
