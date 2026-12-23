import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { isExport } from '@/lib/utils/buildMode'
import {
  earliestExpiry,
  signedExpiry,
  SIGNED_URL_BUFFER_MS
} from '@/lib/db/notion/signedUrlExpiry'

const HOUR = 3600
const DAY = 24 * HOUR
const FRESH = 300

function timestamp(value) {
  if (!value) return 0
  const date = typeof value === 'number' ? value : Date.parse(value)
  return Number.isFinite(date) ? date : 0
}

function articleInterval(post, now) {
  if (!post || post.password || post.status === 'Invisible' || !post.blockMap)
    return 60
  // The fallback Notion resolver returns a raw block type, unlike catalog Page/Post.
  if (post.type === 'page' && !post.slug) return DAY
  if (post.type !== 'Post') return FRESH
  const published =
    timestamp(post.publishDate) || timestamp(post.date?.start_date)
  if (!published) return FRESH
  const age = (now - Math.max(published, timestamp(post.lastEditedDate))) / 1000
  if (age < 7 * DAY)
    return [post.category].flat().includes('活动') ? FRESH : 600
  return age < 30 * DAY ? HOUR : 6 * HOUR
}

function mediaInterval(props, now) {
  let expires = earliestExpiry(props.notice?.blockMap)
  const check = post => {
    if (!post) return
    expires = Math.min(
      expires,
      earliestExpiry(post.blockMap),
      signedExpiry(post.cover),
      signedExpiry(post.page_cover),
      signedExpiry(post.pageCover),
      signedExpiry(post.pageCoverThumbnail)
    )
  }
  check(props.post)
  for (const list of [
    props.posts,
    props.homeSections?.feed,
    props.topicPosts
  ]) {
    if (Array.isArray(list)) list.forEach(check)
  }
  // A failed signature refresh must not cause a regeneration on every hit.
  return Math.max(30, Math.floor((expires - now - SIGNED_URL_BUFFER_MS) / 1000))
}

// Only shrink the object handed to Next. Server-side access checks, sitemap
// generation and other themes still need the complete catalog.
function simpleProps(props) {
  const config = props.NOTION_CONFIG || {}
  if (
    !Array.isArray(props.allLinkPages) ||
    props.allLinkPages.some(page => !page?.short_id || !page.href) ||
    (props.allNavPages?.length && !props.allLinkPages.length) ||
    siteConfig('CUSTOM_RIGHT_CLICK_CONTEXT_MENU', false, config) ||
    siteConfig('THEME_SWITCH', false, config)
  )
    return props

  const compact = { ...props }
  delete compact.allNavPages
  compact.allLinkPages = props.allLinkPages.map(({ short_id, href }) => ({
    short_id,
    href
  }))
  return compact
}

export function pageResult(props, kind, now = Date.now()) {
  const nextPublication = props.__nextPublication
  if (nextPublication) {
    props = { ...props }
    delete props.__nextPublication
  }
  const config = props.NOTION_CONFIG || {}
  const simple = siteConfig('THEME', BLOG.THEME, config) === 'simple'
  const result = {
    props: simple && kind !== 'fullArchive' ? simpleProps(props) : props
  }
  if (isExport()) return result
  if (!simple || process.env.NOTION_TIERED_ISR === 'false') {
    result.revalidate = siteConfig(
      'NEXT_REVALIDATE_SECOND',
      BLOG.NEXT_REVALIDATE_SECOND,
      config
    )
    return result
  }
  let interval = FRESH
  if (kind === 'article') interval = articleInterval(props.post, now)
  if (kind === 'archive' || kind === 'fullArchive' || kind === 'topic')
    interval = HOUR
  if (props.searchIncomplete) interval = 60
  if (
    nextPublication > now &&
    (kind !== 'article' || props.post?.date?.end_date)
  ) {
    interval = Math.min(interval, Math.ceil((nextPublication - now) / 1000))
  }
  result.revalidate = Math.min(interval, mediaInterval(props, now))
  return result
}
