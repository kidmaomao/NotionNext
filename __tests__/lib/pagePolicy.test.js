/** @jest-environment node */
import { pageResult } from '@/lib/server/pagePolicy'
import { signedExpiry } from '@/lib/db/notion/signedUrlExpiry'

jest.mock('@/blog.config', () => ({
  THEME: 'simple',
  NEXT_REVALIDATE_SECOND: 60
}))
jest.mock('@/lib/config', () => ({
  siteConfig: (key, fallback, config) => config[key] ?? fallback
}))

const now = Date.parse('2026-12-23T12:00:00Z')
const ago = days => now - days * 86400000
const post = {
  type: 'Post',
  status: 'Published',
  publishDate: ago(90),
  blockMap: {}
}
const article = changes =>
  pageResult({ post: { ...post, ...changes } }, 'article', now).revalidate
const signed = seconds =>
  'https://file.notion.com/f/f/space/id/picture.jpg?expirationTimestamp=' +
  (now + seconds * 1000)

it.each([
  ['feed', 300],
  ['topic', 3600],
  ['archive', 3600],
  ['fullArchive', 3600]
])('assigns a refresh interval to %s', (kind, seconds) => {
  expect(pageResult({}, kind, now).revalidate).toBe(seconds)
})

it('limits caching by publication and last edit date, even on very old articles', () => {
  expect(article({ publishDate: ago(1), category: '活动' })).toBe(300)
  expect(article({ publishDate: ago(6) })).toBe(600)
  expect(article({ publishDate: ago(7) })).toBe(3600)
  expect(article({ publishDate: ago(29) })).toBe(3600)
  expect(article({ publishDate: ago(30) })).toBe(21600)
  expect(article({ lastEditedDate: new Date(ago(1)).toISOString() })).toBe(600)
  expect(
    article({ publishDate: null, date: { start_date: '2026-12-22' } })
  ).toBe(600)
  expect(article({ publishDate: 'bad-date' })).toBe(300)
  expect(article({ type: 'page' })).toBe(86400)
  expect(article({ type: 'Page', slug: 'updatenote' })).toBe(300)
})

it('does not extend protection, missing pages, or incomplete data', () => {
  expect(article({ password: 'protected' })).toBe(60)
  expect(article({ status: 'Invisible' })).toBe(60)
  expect(article({ blockMap: null })).toBe(60)
  expect(pageResult({ post: null }, 'article').revalidate).toBe(60)
  expect(pageResult({ searchIncomplete: true }, 'feed').revalidate).toBe(60)
})

it('caps media lifetimes before expiry but preserves stable Notion image links', () => {
  const src = signed(1200)
  const image = { type: 'image', properties: { source: [[src]] } }
  expect(
    article({
      blockMap: { signed_urls: { a: src }, block: { a: { value: image } } }
    })
  ).toBe(21600)
  expect(
    article({
      blockMap: { block: { b: { value: { ...image, type: 'video' } } } }
    })
  ).toBe(600)
  expect(article({ type: 'page', blockMap: { signed_urls: { a: src } } })).toBe(
    600
  )
  expect(article({ pageCover: signed(780) })).toBe(180)
  expect(article({ pageCoverThumbnail: signed(0) })).toBe(30)
  expect(
    pageResult({ topicPosts: [{ cover: signed(700) }] }, 'topic', now)
      .revalidate
  ).toBe(100)
  expect(signedExpiry('https://www.notion.so/image/attachment%3Aexample')).toBe(
    Infinity
  )
  expect(signedExpiry('https://www.notion.so/?expirationTimestamp=no')).toBe(
    Infinity
  )
})

it('only removes redundant Simple client data and preserves linked page targets', () => {
  const links = [
    { type: 'Page', title: 'sub', short_id: 'short', href: '/sub' },
    { type: 'Post', title: 'post', short_id: 'post', href: '/article/article' }
  ]
  const input = { allNavPages: [links[1]], allLinkPages: links, post }
  const result = pageResult(input, 'article')
  expect(result.props.allNavPages).toBeUndefined()
  expect(result.props.allLinkPages).toEqual([
    { short_id: 'short', href: '/sub' },
    { short_id: 'post', href: '/article/article' }
  ])
  expect(input.allNavPages).toHaveLength(1)
  expect(result.props.post).toBe(post)
  for (const config of [
    { THEME: 'heo' },
    { THEME_SWITCH: true },
    { CUSTOM_RIGHT_CLICK_CONTEXT_MENU: true }
  ]) {
    expect(
      pageResult({ ...input, NOTION_CONFIG: config }, 'article').props
        .allNavPages
    ).toBe(input.allNavPages)
  }
  expect(
    pageResult({ ...input, allLinkPages: [] }, 'feed').props.allNavPages
  ).toBe(input.allNavPages)
  expect(pageResult(input, 'fullArchive').props).toBe(input)
})

it('wakes up lists for a scheduled post and keeps internal metadata off the page', () => {
  const scheduled = { __nextPublication: now + 50000 }
  const result = pageResult(scheduled, 'archive', now)
  expect(result.revalidate).toBe(50)
  expect(result.props).not.toHaveProperty('__nextPublication')
  expect(pageResult({ ...scheduled, post }, 'article', now).revalidate).toBe(
    21600
  )
})

it('supports the original interval and static exports', () => {
  const saved = { ...process.env }
  try {
    process.env.NOTION_TIERED_ISR = 'false'
    expect(
      pageResult(
        { post, NOTION_CONFIG: { NEXT_REVALIDATE_SECOND: 180 } },
        'article'
      ).revalidate
    ).toBe(180)
    process.env.EXPORT = 'true'
    expect(pageResult({ post }, 'article')).not.toHaveProperty('revalidate')
  } finally {
    process.env = saved
  }
})
