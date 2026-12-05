import { loadArticleSearch } from '@/lib/server/articleSearch'

export { default } from '..'

export function getStaticProps({ params, locale }) {
  return loadArticleSearch({ value: params.keyword, page: params.page, locale })
}

export function getStaticPaths() {
  return {
    paths: [{ params: { keyword: 'NotionNext', page: '1' } }],
    fallback: process.env.EXPORT ? false : 'blocking'
  }
}
