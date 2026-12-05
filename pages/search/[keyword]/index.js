import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { loadArticleSearch } from '@/lib/server/articleSearch'
import { DynamicLayout } from '@/themes/theme'

export default function SearchResults(props) {
  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return <DynamicLayout theme={theme} layoutName='LayoutSearch' {...props} />
}

export function getStaticProps({ params, locale }) {
  return loadArticleSearch({ value: params.keyword, locale })
}

export function getStaticPaths() {
  return {
    paths: [{ params: { keyword: 'NotionNext' } }],
    fallback: process.env.EXPORT ? false : 'blocking'
  }
}
