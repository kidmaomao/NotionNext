/** @jest-environment node */
import {
  getDataFromCache,
  getOrSetDataWithCustomCache
} from '@/lib/cache/cache_manager'
import { fetchGlobalAllData, getPostBlocks } from '@/lib/db/SiteDataApi'
import { loadArticleSearch } from '@/lib/server/articleSearch'

jest.mock('@/lib/cache/cache_manager', () => ({
  getDataFromCache: jest.fn(),
  getOrSetDataWithCustomCache: jest.fn()
}))
jest.mock('@/lib/config', () => ({
  siteConfig: (key, fallback, config) => config?.[key] ?? fallback
}))
jest.mock('@/lib/db/SiteDataApi', () => ({
  cleanPostSummary: post => post,
  fetchGlobalAllData: jest.fn(),
  getPostBlocks: jest.fn()
}))
jest.mock('@/lib/db/notion/getPostBlocks', () => ({
  getPageBlockCacheKey: (id, version) => `page_block_${id}_${version}`
}))
jest.mock('p-limit', () => () => fn => fn())

function article(id, fields) {
  return {
    id,
    title: id,
    type: 'Post',
    status: 'Published',
    lastEditedDate: 1,
    ...fields
  }
}

function record(id, type, fields) {
  return { value: { value: { id, type, ...fields }, role: 'reader' } }
}

beforeEach(() => {
  getDataFromCache.mockResolvedValue(null)
  getOrSetDataWithCustomCache.mockImplementation((key, ttl, load) => load())
})

it('matches only title and tags in the default scope without loading bodies', async () => {
  fetchGlobalAllData.mockResolvedValue({
    allPages: [
      article('title', { title: '测试ABC' }),
      article('tag', { tags: ['abc'] }),
      article('summary', { summary: 'abc' }),
      article('category', { category: 'abc' }),
      article('hidden', { title: 'abc', status: 'Invisible' })
    ],
    NOTION_CONFIG: {}
  })

  const { props } = await loadArticleSearch({ value: ' AbC ' })
  expect(props.posts.map(post => post.id)).toEqual(['title', 'tag'])
  expect(getPostBlocks).not.toHaveBeenCalled()
})

it('finds public body text inside layout blocks and keeps the scope on later pages', async () => {
  fetchGlobalAllData.mockResolvedValue({
    allPages: [
      article('body'),
      article('title', { title: '魔力组合指南' }),
      article('locked', { password: 'protected' }),
      article('hidden', { status: 'Invisible' })
    ],
    NOTION_CONFIG: { POSTS_PER_PAGE: 1 }
  })
  getPostBlocks.mockImplementation(id => {
    if (id === 'title') return { block: { title: record('title', 'page') } }
    return {
      block: {
        body: record('body', 'page', {
          content: ['column', 'locked', 'hidden', 'unlisted']
        }),
        column: record('column', 'column', { content: ['text'] }),
        text: record('text', 'text', {
          properties: { title: [['通过'], ['魔力组合'], ['提高输出']] }
        }),
        locked: record('locked', 'page', { content: ['secret'] }),
        secret: record('secret', 'text', {
          properties: { title: [['加密关键词']] }
        }),
        hidden: record('hidden', 'page', {
          properties: { title: [['隐藏关键词']] }
        }),
        unlisted: record('unlisted', 'page', {
          properties: { title: [['子页关键词']] }
        })
      }
    }
  })

  const { props } = await loadArticleSearch({
    value: '魔力组合',
    searchContent: true,
    page: '2'
  })
  expect(props).toMatchObject({
    searchContent: true,
    page: '2',
    postCount: 2,
    posts: [{ id: 'body', results: ['通过魔力组合提高输出'] }]
  })
  expect(getPostBlocks.mock.calls.map(([id]) => id)).toEqual(['body', 'title'])

  const filtered = await loadArticleSearch({
    value: '关键词',
    searchContent: true
  })
  expect(filtered.props.posts).toEqual([])
  expect(filtered.props.searchIncomplete).toBe(false)
})

it('keeps title matches and reports when a public body is unavailable', async () => {
  fetchGlobalAllData.mockResolvedValue({
    allPages: [article('matched')],
    NOTION_CONFIG: {}
  })
  getPostBlocks.mockResolvedValue(null)

  const { props } = await loadArticleSearch({
    value: 'matched',
    searchContent: true
  })
  expect(props).toMatchObject({
    postCount: 1,
    searchIncomplete: true,
    posts: [{ id: 'matched' }]
  })
})
