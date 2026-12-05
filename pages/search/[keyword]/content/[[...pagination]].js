import { loadArticleSearch } from '@/lib/server/articleSearch'

export { default } from '..'

export function getStaticProps({ params, locale }) {
  const segments = params.pagination || []
  if (segments.length && (segments.length !== 2 || segments[0] !== 'page')) {
    return { notFound: true }
  }
  return loadArticleSearch({
    value: params.keyword,
    page: segments[1],
    locale,
    searchContent: true
  })
}

export function getStaticPaths() {
  return { paths: [], fallback: process.env.EXPORT ? false : 'blocking' }
}
