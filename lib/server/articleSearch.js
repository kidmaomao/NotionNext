import { createHash } from 'node:crypto'
import pLimit from 'p-limit'
import BLOG from '@/blog.config'
import {
  getDataFromCache,
  getOrSetDataWithCustomCache
} from '@/lib/cache/cache_manager'
import { siteConfig } from '@/lib/config'
import {
  cleanPostSummary,
  fetchGlobalAllData,
  getPostBlocks
} from '@/lib/db/SiteDataApi'
import { getPageContentText } from '@/lib/db/notion/getPageContentText'
import { getPageBlockCacheKey } from '@/lib/db/notion/getPostBlocks'
import {
  matchesTitleOrTag,
  searchableArticles,
  searchKeyword
} from '@/lib/site/articleSearch'
import { adapterNotionBlockMap } from '@/lib/utils/notion.util'
import { getPublicPostBlockMap, normalizePostId } from '@/lib/utils/publicPost'

const fetchBody = pLimit(8)
const bodyCacheSeconds = 86_400

async function readSearchBody(post, hiddenPages, visibilityKey) {
  if (!post.id) throw new Error('Article id is missing')
  const blockKey = getPageBlockCacheKey(post.id, post.lastEditedDate)
  const key = `search_body_v1_${blockKey}_${visibilityKey}`
  const cached = await getDataFromCache(key, true)
  if (cached) return cached.text

  const entry = await getOrSetDataWithCustomCache(key, bodyCacheSeconds, () =>
    fetchBody(async () => {
      const raw =
        (await getDataFromCache(blockKey, true)) ||
        (await getPostBlocks(post.id, 'search-body', {
          cacheVersion: post.lastEditedDate
        }))
      const recordMap = getPublicPostBlockMap(
        post,
        adapterNotionBlockMap(raw),
        hiddenPages
      )
      const root = Object.entries(recordMap.block).find(
        ([id]) => normalizePostId(id) === normalizePostId(post.id)
      )?.[1]?.value
      if (!root || root.alive === false)
        throw new Error('Article body is unavailable')

      // Layout blocks may only have children. Nested page titles are separate documents.
      for (const { value: block } of Object.values(recordMap.block)) {
        if (block?.type === 'page' && block !== root) delete block.properties
        else if (block) block.properties ??= {}
      }
      const text = getPageContentText(
        { ...post, content: root.content },
        recordMap,
        ' '
      )
      return { text: text.replace(/\s+/gu, ' ').trim() }
    })
  )
  return entry.text
}

function matchingExcerpt(text, term) {
  const index = text.toLowerCase().indexOf(term)
  if (index < 0) return ''
  const start = Math.max(0, index - 36)
  const end = index + term.length + 56
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}

async function searchBodies(posts, allPages, term) {
  const hiddenPages = allPages
    .filter(page => page.password || page.status !== 'Published')
    .map(({ id }) => ({ id, password: true }))
  // A linked or synced block may have become private since the body was cached.
  const visibilityKey = createHash('sha256')
    .update(JSON.stringify(hiddenPages.map(page => page.id).sort()))
    .digest('hex')

  const matches = await Promise.all(
    posts.map(async post => {
      const titleOrTag = matchesTitleOrTag(post, term)
      if (post.password) return { post, titleOrTag }

      try {
        const text = await readSearchBody(post, hiddenPages, visibilityKey)
        return { post, titleOrTag, excerpt: matchingExcerpt(text, term) }
      } catch {
        return { post, titleOrTag, unavailable: true }
      }
    })
  )
  const ordered = [
    ...matches.filter(match => match.titleOrTag),
    ...matches.filter(match => !match.titleOrTag && match.excerpt)
  ]
  return {
    posts: ordered.map(({ post, excerpt }) =>
      excerpt ? { ...post, results: [excerpt] } : post
    ),
    searchIncomplete: matches.some(match => match.unavailable)
  }
}

export async function loadArticleSearch({
  value,
  locale,
  page,
  searchContent = false
}) {
  const keyword = searchKeyword(value)
  if (
    page !== undefined &&
    (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)))
  ) {
    return { notFound: true }
  }

  const { allPages = [], ...props } = await fetchGlobalAllData({
    from: 'search-props',
    locale
  })
  const articles = searchableArticles(allPages)
  const term = keyword.toLowerCase()
  const { posts, searchIncomplete } =
    term && searchContent
      ? await searchBodies(articles, allPages, term)
      : {
          posts: term
            ? articles.filter(post => matchesTitleOrTag(post, term))
            : [],
          searchIncomplete: false
        }

  const pageSize = Math.max(
    1,
    Math.floor(Number(siteConfig('POSTS_PER_PAGE', 12, props.NOTION_CONFIG))) ||
      12
  )
  const scroll =
    page === undefined &&
    siteConfig('POST_LIST_STYLE', 'page', props.NOTION_CONFIG) === 'scroll'
  const first = ((Number(page) || 1) - 1) * pageSize
  const visible = scroll ? posts : posts.slice(first, first + pageSize)
  return {
    props: {
      ...props,
      posts: visible.map(post => ({
        ...cleanPostSummary(post),
        ...(post.results && !post.password ? { results: post.results } : {})
      })),
      postCount: posts.length,
      keyword,
      searchContent,
      searchIncomplete,
      ...(page !== undefined ? { page, currentSearch: keyword } : {})
    },
    revalidate: process.env.EXPORT
      ? undefined
      : siteConfig(
          'NEXT_REVALIDATE_SECOND',
          BLOG.NEXT_REVALIDATE_SECOND,
          props.NOTION_CONFIG
        )
  }
}
