import { pageResult } from '@/lib/server/pagePolicy'
import { resolvePostProps } from '@/lib/db/SiteDataApi'
import Slug from '..'
import { getStaticPathsBase } from '@/lib/build/staticPaths'
import { checkSlugHasOneSlash } from '@/lib/utils/post'

/**
 * 根据notion的slug访问页面
 * 解析二级目录 /article/about
 * @param {*} props
 * @returns
 */
const PrefixSlug = props => {
  return <Slug {...props} />
}

export async function getStaticPaths() {
  return getStaticPathsBase({
    from: 'slug-paths',
    filterFn: row => checkSlugHasOneSlash(row),
    mapPageToParams: row => ({
      params: {
        prefix: row.slug.split('/')[0],
        slug: row.slug.split('/')[1]
      }
    })
  })
}

export async function getStaticProps({ params: { prefix, slug }, locale, revalidateReason }) {
  const props = await resolvePostProps({
    prefix,
    slug,
    locale,
    revalidateReason,
  })

  return { ...pageResult(props, 'article'), notFound: !props.post }
}

export default PrefixSlug
