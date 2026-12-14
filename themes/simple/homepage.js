import { siteConfig } from '@/lib/config'
import {
  getPublishedTypedPages,
  isMomentPage,
  publicationDay,
  sortTypedPagesByPublishDate
} from '@/lib/site/typedCollections'

const navigationOrder = ['攻略', '汇总', '心得', '情报', '活动', '其他']
export const homepageOrder = [
  '情报',
  '汇总',
  '心得',
  '攻略',
  '活动',
  '其他',
  '消费'
]
export const postsPerSection = 5

export function sortSimpleCategories(categories, order = navigationOrder) {
  const ranks = new Map(order.map((name, index) => [name, index]))
  ranks.set('辟谣', order.length + 1)
  return [...(categories ?? [])].sort(
    (left, right) =>
      (ranks.get(left.name) ?? order.length) -
      (ranks.get(right.name) ?? order.length)
  )
}

export function simpleCategoryHref(name) {
  return `/category/${encodeURIComponent(name)}`
}

export function buildSimpleTopicPosts(allPages) {
  const posts = getPublishedTypedPages({ allPages, type: 'Post' })
  return sortTypedPagesByPublishDate(posts).map(toFeedArticle)
}

export function toPostLink(post) {
  return {
    href: post.href,
    title: post.title ?? '',
    date: publicationDay(post)
  }
}

export function toArticleCard(post) {
  const card = toPostLink(post)
  const tags = (post.tags || []).filter(Boolean).slice(0, 2)
  if (tags.length) card.tags = tags
  if (post.pageIcon) card.icon = post.pageIcon
  if (!post.password) {
    const cover = post.pageCover || post.pageCoverThumbnail
    if (cover) card.cover = cover
    else if (/布里列赫|布本/.test([post.title, ...tags].join(' '))) {
      card.cover = '/images/bri-leith-cover.webp'
    }
  }
  return card
}

export function getMomentCommentProvider(config) {
  if (siteConfig('COMMENT_TWIKOO_ENV_ID', '', config)) return 'twikoo'
  return String(siteConfig('COMMENT_NOTION_ENABLE', false, config)) === 'true'
    ? 'notion'
    : null
}

export function buildSimpleMoments(publishedPosts) {
  return sortTypedPagesByPublishDate(publishedPosts)
    .filter(
      post =>
        isMomentPage(post) && post.status === 'Published' && !post.password
    )
    .map(post => ({
      ...toPostLink(post),
      id: post.id || '',
      comments: post.comment !== 'Hide',
      anchor: 'say-' + (post.id || post.href).replace(/[^\p{L}\p{N}_-]/gu, '-'),
      time: (
        post.date?.start_time ||
        post.date?.start_date?.split('T')[1] ||
        ''
      ).slice(0, 5),
      text: post.summary?.trim() || post.title || '',
      end: post.date?.end_date || ''
    }))
    .sort(
      (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)
    )
}

function latestSimpleMoment(moments, now) {
  return (
    buildSimpleMoments(moments).find(
      note =>
        !note.end ||
        Date.parse(note.end.slice(0, 10) + 'T23:59:59.999+08:00') >= now
    ) || null
  )
}

export function toFeedArticle(post) {
  const { cover } = toArticleCard(post)
  const summary =
    !post.password && typeof post.summary === 'string'
      ? post.summary
          .trim()
          .replace(/^\d{4}-\d{1,2}-\d{1,2}\s+/, '')
          .slice(0, 100)
      : ''
  return {
    ...toPostLink(post),
    ...(post.id && { id: post.id }),
    category: post.category || '未分类',
    tags: post.tags || [],
    ...(summary && !post.title?.includes(summary) && { summary }),
    edited: new Date(post.lastEditedDate).getTime() || 0,
    ...(post.pinned === true && { pinned: true }),
    ...(!post.password && post.pageIcon && { icon: post.pageIcon }),
    ...(cover && { cover })
  }
}

export function buildBlogHome(posts, moments, now = Date.now()) {
  // Build the index before pagination, without loading article bodies.
  const feed = sortTypedPagesByPublishDate(posts).map(toFeedArticle)
  return { feed, latestMoment: latestSimpleMoment(moments, now) }
}

export function buildSimpleHomepage(
  publishedPosts,
  categoryOptions,
  now = Date.now()
) {
  const orderedPosts = sortTypedPagesByPublishDate(
    publishedPosts.filter(post => !isMomentPage(post))
  )
  const categoryPosts = new Map(
    (categoryOptions ?? []).map(({ name }) => [name, []])
  )
  const pinnedPosts = []
  const uncategorized = []
  const latestMoment = latestSimpleMoment(publishedPosts, now)

  for (const post of orderedPosts) {
    if (post.pinned === true) pinnedPosts.push(toPostLink(post))
    const posts = categoryPosts.get(post.category) ?? uncategorized
    if (posts.length < postsPerSection) posts.push(toArticleCard(post))
  }

  const groups = [...categoryPosts]
    .filter(([, posts]) => posts.length > 0)
    .map(([name, posts]) => ({ name, href: simpleCategoryHref(name), posts }))

  if (uncategorized.length) {
    groups.push({ name: '未分类', href: '/archive', posts: uncategorized })
  }

  return {
    groups: sortSimpleCategories(groups, homepageOrder),
    pinnedPosts,
    latestMoment,
    latestPosts: orderedPosts.slice(0, postsPerSection).map(post => ({
      ...toPostLink(post),
      icon: post.pageIcon || ''
    }))
  }
}

export function noticeHeadline(notice) {
  if (notice?.password || !notice?.blockMap?.block) return ''
  const blocks = notice.blockMap.block
  const root = Object.values(blocks).find(({ value }) => value?.type === 'page')
  for (const id of root?.value?.content || []) {
    const block = blocks[id]?.value
    if (block?.type !== 'text') continue
    const text = (block.properties?.title || [])
      .map(run => run[0])
      .join('')
      .trim()
    if (text) return text.split(/\r?\n/)[0]
  }
  return ''
}
