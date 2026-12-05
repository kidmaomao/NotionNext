import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { cleanPostSummaries, fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import {
  matchesTitleOrTag,
  searchableArticles,
  searchKeyword
} from '@/lib/site/articleSearch'
import { DynamicLayout } from '@/themes/theme'
import { useRouter } from 'next/router'

/**
 * 搜索路由
 * @param {*} props
 * @returns
 */
const Search = props => {
  const router = useRouter()
  const keyword = searchKeyword(router.query.s)
  const term = keyword.toLowerCase()
  const posts = keyword
    ? props.posts.filter(post => matchesTitleOrTag(post, term))
    : []

  const theme = siteConfig('THEME', BLOG.THEME, props.NOTION_CONFIG)
  return (
    <DynamicLayout
      theme={theme}
      layoutName='LayoutSearch'
      {...props}
      posts={posts}
      postCount={posts.length}
      keyword={keyword}
      clientSearch
    />
  )
}

/**
 * 浏览器前端搜索
 */
export async function getStaticProps({ locale }) {
  const props = await fetchGlobalAllData({
    from: 'search-props',
    locale
  })
  const { allPages } = props
  props.posts = cleanPostSummaries(searchableArticles(allPages))
  delete props.allPages
  return {
    props,
    revalidate: process.env.EXPORT
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}

export default Search
