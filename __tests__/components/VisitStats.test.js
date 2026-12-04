import { act, render, screen, waitFor } from '@testing-library/react'
import { ArticleViewCount } from '@/components/VisitStats'
import { useRouter } from 'next/router'

jest.mock('next/router', () => ({ useRouter: jest.fn() }))

const postId = '3bc5bc0b-8896-8057-bb4a-f741c7687f68'
const visitorId = '11223344-5566-7788-9900-aabbccddeeff'
const savedFetch = global.fetch
const countResponse = count => ({
  ok: true,
  json: async () => ({ articleViews: count })
})
const cacheKey = 'noginogi:article-views:v1:' + postId

beforeEach(() => {
  sessionStorage.clear()
  useRouter.mockReturnValue({ asPath: '/article/example', isReady: true })
  global.fetch = jest.fn().mockResolvedValue(countResponse(123))
  Object.defineProperty(global.crypto, 'randomUUID', {
    configurable: true,
    value: () => visitorId
  })
})

afterAll(() => {
  global.fetch = savedFetch
})

test('records an article with one request and displays the saved count', async () => {
  render(<ArticleViewCount postId={postId} />)
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  )
  expect(global.fetch).toHaveBeenCalledTimes(1)
  expect(global.fetch).toHaveBeenCalledWith(
    '/api/visit-stats',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ postId, visitorId })
    })
  )
})

test('does not count theme queries or anchor changes as a new visit', async () => {
  const view = render(<ArticleViewCount postId={postId} />)
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  )
  useRouter.mockReturnValue({
    asPath: '/article/example?theme=simple#heading',
    isReady: true
  })
  view.rerender(<ArticleViewCount postId={postId} />)
  expect(global.fetch).toHaveBeenCalledTimes(1)
})

test('skips counting until an article and router are ready', async () => {
  const view = render(<ArticleViewCount />)
  expect(screen.queryByTestId('article-view-count')).not.toBeInTheDocument()
  expect(global.fetch).not.toHaveBeenCalled()

  useRouter.mockReturnValue({ isReady: false })
  view.rerender(<ArticleViewCount postId={postId} />)
  expect(global.fetch).not.toHaveBeenCalled()

  useRouter.mockReturnValue({ isReady: true })
  view.rerender(<ArticleViewCount postId={postId} />)
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  )
  expect(global.fetch).toHaveBeenCalledTimes(1)
})

test('shows unavailable on failure and keeps the region visible', async () => {
  global.fetch.mockRejectedValue(new Error('offline'))
  render(<ArticleViewCount postId={postId} />)
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent(
      '浏览次数暂不可用'
    )
  )
  expect(screen.getByTestId('article-view-count')).toBeVisible()
})

test.each([null, -1, '123'])(
  'reports an invalid count of %s as unavailable',
  async count => {
    global.fetch.mockResolvedValue(countResponse(count))
    render(<ArticleViewCount postId={postId} />)
    await waitFor(() =>
      expect(screen.getByTestId('article-view-count')).toHaveTextContent(
        '浏览次数暂不可用'
      )
    )
  }
)

test('ignores an old response after navigating to another article', async () => {
  let completeOld
  global.fetch.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        completeOld = resolve
      })
  )
  const view = render(<ArticleViewCount postId={postId} />)
  view.rerender(
    <ArticleViewCount postId='8815bc0b-8896-8057-bb4a-f741c7687f68' />
  )
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  )
  await act(async () => completeOld(countResponse(999)))
  expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
})

function cacheCount(overrides = {}) {
  sessionStorage.setItem(
    cacheKey,
    JSON.stringify({ savedAt: Date.now(), count: 123, ...overrides })
  )
}

test('displays saved counts while recording a view', async () => {
  cacheCount()
  let complete
  global.fetch.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        complete = resolve
      })
  )
  render(<ArticleViewCount postId={postId} />)
  expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  expect(global.fetch).toHaveBeenCalledTimes(1)
  complete(countResponse(124))
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('124')
  )
  expect(
    screen
      .getByTestId('article-view-count')
      .querySelectorAll('[data-flipping="true"]')
  ).toHaveLength(1)
  expect(JSON.parse(sessionStorage.getItem(cacheKey)).count).toBe(124)
})

test.each([
  ['expired', { savedAt: Date.now() - 300001 }],
  ['invalid', { count: null }]
])('ignores %s cached counts', async (_, entry) => {
  cacheCount(entry)
  render(<ArticleViewCount postId={postId} />)
  expect(screen.getByTestId('article-view-count')).toHaveTextContent('…')
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent('123')
  )
})

test('reports a failed refresh instead of presenting a cached count as live', async () => {
  cacheCount()
  global.fetch.mockRejectedValue(new Error('offline'))
  render(<ArticleViewCount postId={postId} />)
  await waitFor(() =>
    expect(screen.getByTestId('article-view-count')).toHaveTextContent(
      '浏览次数暂不可用'
    )
  )
})
