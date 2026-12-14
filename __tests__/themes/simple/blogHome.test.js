import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { getPublishedTypedPages } from '@/lib/site/typedCollections'
import { useGlobal } from '@/lib/global'
import {
  matchesTitleOrTag,
  searchHref,
  searchTitles
} from '@/lib/site/articleSearch'
import BlogHome from '@/themes/simple/components/BlogHome'
import ArticleBookmark from '@/themes/simple/components/ArticleBookmark'
import HomeUpdates from '@/themes/simple/components/HomeUpdates'
import { buildBlogHome } from '@/themes/simple/homepage'
import { recordArticle } from '@/themes/simple/reading'

jest.mock(
  'next/image',
  () =>
    function TestImage({ unoptimized, ...props }) {
      return require('react').createElement('img', props)
    }
)

jest.mock(
  '@/components/SmartLink',
  () =>
    function Link({ prefetch, ...props }) {
      return <a {...props} />
    }
)
jest.mock('@/themes/simple/components/MenuList', () => ({
  MenuList: () => null
}))
jest.mock('@/themes/simple/components/SocialButton', () => () => null)
jest.mock('@/themes/simple/components/Announcement', () => () => null)
jest.mock('@/lib/config', () => ({ siteConfig: () => '氪的猫' }))
jest.mock('@/lib/global', () => ({ useGlobal: jest.fn() }))
jest.mock('next/dynamic', () => () => () => null)

const day = '2026-12-09'
const post = (href, title, extra = {}) => ({
  type: 'Post',
  status: 'Published',
  href,
  title,
  category: '攻略',
  publishDate: Date.parse(day),
  lastEditedDate: day,
  pageCover: '/cover.webp',
  ...extra
})
const posts = [
  post('/news', '韩服更新', { tags: ['布里列赫'], category: '情报' }),
  post('/list', '欧甘版本布本四王双人整理', { category: '汇总' }),
  post('/boss', '布里列赫四王', { pinned: true })
]
const note = post('/say/one', '说说模版', {
  type: 'Moment',
  summary: '新版本睡前检查\n\n① 做公会任务\n② 领票\n③ 公会票\n④ 去敦巴伦'
})
const home = (articles = posts, notes = [note]) => (
  <BlogHome
    siteInfo={{ title: '洛奇记事本' }}
    homeSections={buildBlogHome(articles, notes)}
  />
)
const list = () => within(screen.getByRole('region', { name: '文章' }))
const find = query =>
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })

beforeEach(() => {
  useGlobal.mockReturnValue({ isDarkMode: false, toggleDarkMode: jest.fn() })
  localStorage.clear()
  sessionStorage.clear()
  window.scrollTo = jest.fn()
  Element.prototype.scrollIntoView = jest.fn()
})

test('the index includes the whole public catalog without bodies, protected covers or expired notes', () => {
  const allPages = [
    ...posts,
    note,
    post('/private', '草稿', { status: 'Invisible' }),
    post('/locked', '受保护', {
      password: 'locked',
      pageIcon: '/private.png',
      summary: 'secret',
      blockMap: {}
    })
  ]
  const articles = getPublishedTypedPages({ allPages, type: 'Post' })
  const { feed, latestMoment } = buildBlogHome(
    articles,
    [
      { ...note, date: { start_date: day, end_date: day } },
      { ...note, password: 'locked' }
    ],
    Date.parse('2026-12-10')
  )
  expect(latestMoment).toBeNull()
  expect(feed.map(p => p.href)).toEqual(['/news', '/list', '/boss', '/locked'])
  expect(feed.at(-1)).toEqual({
    href: '/locked',
    title: '受保护',
    date: day,
    edited: Date.parse(day),
    tags: [],
    category: '攻略'
  })
})

test('matches aliases in both directions without losing literal matches, and ranks titles first', () => {
  for (const keyword of ['布本', '布里列赫']) {
    expect(searchTitles(posts, keyword).map(p => p.href)).toEqual([
      '/boss',
      '/list',
      '/news'
    ])
  }
  expect(matchesTitleOrTag(posts[1], '本')).toBe(true)
  expect(matchesTitleOrTag({ title: 'G29' }, 'g29')).toBe(true)
  expect(searchTitles(posts, '布本四王')).toHaveLength(2)
  expect(searchHref('..', true)).toBe('/search/%20../content')
})

test('shows every line of the latest note inline with no picture or extra click, including in compact mode', () => {
  render(home())
  const verify = () => {
    const moment = screen.getByRole('article', { name: '最新说说' })
    expect(moment).toHaveTextContent('① 做公会任务 ② 领票 ③ 公会票 ④ 去敦巴伦')
    expect(moment.querySelector('img')).toBeNull()
    expect(
      within(moment).getByRole('link', { name: '全部说说' })
    ).toHaveAttribute('href', '/say')
  }
  verify()
  expect(
    within(screen.getByRole('article', { name: '最新说说' })).getAllByRole(
      'listitem'
    )
  ).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: '纯文字' }))
  verify()
  expect(list().getByRole('list').querySelector('img')).toBeNull()
  expect(localStorage.getItem('nogi.articles.view')).toBe('text')
})

test('the notice has a separate preview and only opens on demand, with or without a note', () => {
  const notice = {
    blockMap: {
      block: {
        root: { value: { type: 'page', content: ['intro'] } },
        intro: {
          value: {
            type: 'text',
            properties: { title: [['网站更新了\n第二段']] }
          }
        }
      }
    }
  }
  const short = { text: '明天见', date: day }
  const view = render(<HomeUpdates note={short} notice={notice} />)
  const moment = screen.getByRole('article', { name: '最新说说' })
  expect(moment).toHaveTextContent('明天见')
  expect(moment).not.toHaveTextContent('网站更新了')
  expect(within(moment).queryByRole('list')).toBeNull()
  const preview = screen.getByRole('button', { name: /公告板.*网站更新了/ })
  expect(preview).not.toHaveTextContent('第二段')
  const dialog = view.container.querySelector('dialog')
  const open = jest.fn()
  dialog.showModal = open
  expect(open).not.toHaveBeenCalled()
  fireEvent.click(preview)
  expect(open).toHaveBeenCalledTimes(1)
  view.rerender(<HomeUpdates notice={notice} />)
  expect(screen.queryByRole('article')).toBeNull()
  expect(screen.getByText('网站更新了')).toBeVisible()
  view.rerender(<HomeUpdates notice={{ ...notice, password: 'secret' }} />)
  expect(view.container).toBeEmptyDOMElement()
})

test('the text view keeps the second column as the saved article after reloading', () => {
  recordArticle('/list', day)
  const first = render(home())
  fireEvent.click(list().getByRole('button', { name: '纯文字' }))
  list().getByRole('list').getBoundingClientRect = () => ({ top: 59 })
  const rows = list().getAllByRole('listitem')
  for (const row of rows) row.getBoundingClientRect = () => ({ top: 61 })
  fireEvent.scroll(window)
  fireEvent(window, new Event('pagehide'))
  first.unmount()
  render(home())
  expect(document.getElementById('last-seen')).toHaveTextContent(posts[1].title)
})

test.each(['图文列表', '纯文字'])(
  '%s centers and keeps the specific resumed article highlighted',
  mode => {
    recordArticle('/list', day)
    const first = render(home())
    fireEvent.click(list().getByRole('button', { name: mode }))
    const [above, target] = list().getAllByRole('listitem')
    const scroll = jest.fn()
    target.scrollIntoView = scroll
    const resume = list().getByRole('link', { name: /上次看到这里 · 欧甘/ })
    expect(target).not.toHaveAttribute('data-resumed')
    fireEvent.click(resume)
    expect(target).toHaveAttribute('data-resumed')
    expect(document.querySelectorAll('[data-resumed]')).toHaveLength(1)
    expect(within(target).getByRole('link')).toHaveFocus()
    expect(scroll).toHaveBeenCalledWith(
      expect.objectContaining({ block: 'center' })
    )
    fireEvent.click(resume)
    expect(scroll).toHaveBeenCalledTimes(2)
    above.getBoundingClientRect = () => ({ top: 82, bottom: 140 })
    target.getBoundingClientRect = () => ({ top: 340, bottom: 410 })
    Object.defineProperty(target, 'offsetTop', { value: 340 })
    fireEvent.scroll(window)
    fireEvent(window, new Event('pagehide'))
    first.unmount()
    render(home())
    expect(document.getElementById('last-seen')).toHaveAttribute(
      'data-href',
      '/list'
    )
  }
)

test.each(['图文列表', '纯文字'])(
  '%s switches category in place without scrolling the page',
  mode => {
    render(home())
    fireEvent.click(list().getByRole('button', { name: mode }))
    const scroll = jest.fn()
    screen.getByRole('region', { name: '文章' }).scrollIntoView = scroll
    for (const name of ['情报', '汇总', '攻略', '全部']) {
      const tab = list().getByRole('button', { name })
      fireEvent.click(tab)
      expect(tab).toHaveAttribute('aria-pressed', 'true')
      expect(list().getAllByRole('listitem')).toHaveLength(
        name === '全部' ? 3 : 1
      )
    }
    expect(scroll).not.toHaveBeenCalled()
    expect(window.scrollTo).not.toHaveBeenCalled()
  }
)

test('the navigation uses the existing site appearance handler in both modes', () => {
  const toggleDarkMode = jest.fn()
  useGlobal.mockReturnValue({ isDarkMode: false, toggleDarkMode })
  const view = render(home())
  const nav = within(screen.getByRole('navigation', { name: '网站导航' }))
  fireEvent.click(nav.getByRole('button', { name: '切换到夜间模式' }))
  expect(toggleDarkMode).toHaveBeenCalledTimes(1)
  useGlobal.mockReturnValue({ isDarkMode: true, toggleDarkMode })
  view.rerender(home())
  fireEvent.click(nav.getByRole('button', { name: '切换到日间模式' }))
  expect(toggleDarkMode).toHaveBeenCalledTimes(2)
})

test('the illustrated timeline groups by day under each month and keeps search results ranked', () => {
  render(
    home([
      ...posts,
      post('/older', '旧布本', { publishDate: Date.parse('2025-09-12') })
    ])
  )
  const rail = list().getByRole('navigation', { name: '文章时间轴' })
  const month = within(rail).getByRole('button', { name: '2025 年 9 月' })
  fireEvent.click(month)
  expect(month).toHaveAttribute('aria-current', 'location')
  expect(
    within(list().getByRole('list', { name: '2025.09.12' })).getAllByRole(
      'listitem'
    )
  ).toHaveLength(1)
  const today = list().getByRole('list', { name: '2026.12.09' })
  expect(within(today).getAllByRole('listitem')).toHaveLength(3)
  expect(list().getAllByRole('heading', { level: 2 })).toHaveLength(2)
  expect(today.querySelector('time')).toBeNull()
  expect(
    list().getByRole('link', { name: '旧布本' }).querySelector('img')
  ).toBeInTheDocument()
  find('布本')
  expect(list().queryByRole('navigation')).toBeNull()
  expect(list().getAllByRole('listitem')).toHaveLength(4)
  expect(list().queryByRole('heading', { level: 2 })).toBeNull()
  expect(list().getByRole('list').querySelectorAll('time')).toHaveLength(4)
  find('')
  expect(list().getByRole('navigation', { name: '文章时间轴' })).toBeVisible()
})

test('recent updates group by the edited date in both views and preserve the day for text rows', () => {
  render(
    home([
      post('/edited', '修订记录', { lastEditedDate: '2027-01-03T17:00:00Z' }),
      post('/old', '上月文章')
    ])
  )
  fireEvent.change(screen.getByRole('combobox', { name: '筛选文章' }), {
    target: { value: 'edited' }
  })
  const label = list().getByRole('heading', { name: '更新于 2027.01.04' })
  expect(label.querySelector('time')).toHaveAttribute('datetime', '2027-01-04')
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  fireEvent.click(list().getByRole('button', { name: '纯文字' }))
  expect(list().getByText('4 日')).toHaveAttribute('datetime', '2027-01-04')
})

test('IME composition, zero matches, submit and clearing never scroll a visible feed', () => {
  render(home())
  const section = screen.getByRole('region', { name: '文章' })
  section.getBoundingClientRect = () => ({ top: 150 })
  const scroll = jest.fn()
  section.scrollIntoView = scroll
  const input = screen.getByRole('searchbox')
  fireEvent.compositionStart(input)
  find('bu li lie he')
  expect(input).toHaveValue('bu li lie he')
  expect(list().getAllByRole('listitem')).toHaveLength(3)
  fireEvent.keyDown(input, { key: 'Escape', isComposing: true })
  expect(input).toHaveValue('bu li lie he')
  fireEvent.compositionEnd(input, { target: { value: '欧甘' } })
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  find('不存在')
  expect(list().queryByRole('listitem')).toBeNull()
  fireEvent.submit(input.form)
  fireEvent.click(screen.getByRole('button', { name: '清除关键词' }))
  expect(list().getAllByRole('listitem')).toHaveLength(3)
  expect(scroll).not.toHaveBeenCalled()
  expect(window.scrollTo).not.toHaveBeenCalled()
})

test('typing, clearing and filtering work in place, with an explicit link to full text', () => {
  render(home())
  find('布本')
  expect(list().getAllByRole('listitem')).toHaveLength(3)
  expect(list().getByText(/同时搜索正文/)).toHaveAttribute(
    'href',
    '/search/%E5%B8%83%E6%9C%AC/content'
  )
  fireEvent.click(screen.getByRole('button', { name: '攻略' }))
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  expect(
    list().getByRole('heading', { name: /布里列赫四王/ })
  ).toBeInTheDocument()
  find('不存在')
  expect(list().getByText('没有符合条件的文章。')).toBeInTheDocument()
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
  expect(list().getAllByRole('listitem')).toHaveLength(3)
})

test('opening an article dims just that version and a later edit restores it to unread', () => {
  recordArticle('/boss', day)
  const view = render(home())
  const boss = () =>
    within(list().getByRole('list')).getByRole('link', { name: /布里列赫四王/ })
  expect(boss()).toHaveAttribute('data-read', 'true')
  fireEvent.change(screen.getByRole('combobox', { name: '筛选文章' }), {
    target: { value: 'unread' }
  })
  expect(list().getAllByRole('listitem')).toHaveLength(2)
  const edited = '2026-12-11T16:05:00Z'
  view.rerender(
    home([...posts.slice(0, 2), { ...posts[2], lastEditedDate: edited }])
  )
  expect(boss()).toHaveTextContent('有更新')
  expect(boss().closest('li')).toHaveTextContent('更新于 2026.12.12')
  recordArticle('/boss', edited)
  act(() => window.dispatchEvent(new Event('storage')))
  expect(list().getAllByRole('listitem')).toHaveLength(2)
})

test('the previous newest article is the return boundary across visits', () => {
  const first = render(home())
  expect(screen.queryByText('上次看到这里')).toBeNull()
  first.unmount()
  render(
    home([
      post('/new', '今天的笔记', { publishDate: Date.parse('2026-12-12') }),
      ...posts
    ])
  )
  expect(list().getByRole('link', { name: /新增 1 篇/ })).toHaveAttribute(
    'href',
    '#last-seen'
  )
  const target = document.getElementById('last-seen')
  expect(target).toHaveTextContent('韩服更新')
  expect(within(target).getByText('上次看到这里')).toBeInTheDocument()
})

test('the toolbar shows the matching count when the reading shortcut is unavailable', () => {
  recordArticle('/list', day)
  render(home())
  const resume = () => list().queryByRole('link', { name: /上次看到这里/ })
  expect(resume()).toHaveAttribute('href', '#last-seen')
  fireEvent.click(list().getByRole('button', { name: '情报' }))
  expect(resume()).toBeNull()
  expect(list().getByText('共 1 篇文章')).toBeInTheDocument()
  find('布本')
  expect(list().queryByText('共 1 篇文章')).toBeNull()
  expect(list().getByText('搜索结果 · 3 篇')).toBeInTheDocument()
  fireEvent.click(list().getByRole('button', { name: '清空搜索' }))
  expect(resume()).toHaveAttribute('href', '#last-seen')
})

test('keeps region names searchable and visible in both densities and handles failed cover loads', () => {
  render(
    home([post('/kr', '【韩服】冬季活动'), post('/tw', '【台服】冬季活动')])
  )
  const kr = list().getByRole('link', { name: /韩服.*冬季活动/ })
  expect(within(kr).getByRole('heading')).toHaveTextContent('冬季活动')
  expect(kr.querySelector('img')).toHaveAttribute('src', '/cover.webp')
  fireEvent.error(kr.querySelector('img'))
  expect(kr.querySelector('img')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '纯文字' }))
  find('台服')
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  expect(list().getByRole('link', { name: /台服.*冬季活动/ })).toBeVisible()
})

test('keeps both source fields, uses the correct return link, and only dims the opened post', () => {
  const articles = [{ ...posts[0], pageIcon: '🎼' }, ...posts.slice(1)]
  expect(buildBlogHome(articles, []).feed[0]).toMatchObject({
    icon: '🎼',
    cover: '/cover.webp'
  })
  recordArticle('/list', day)
  render(home(articles))
  expect(
    list().getByRole('link', { name: /上次看到这里 · 欧甘/ })
  ).toHaveAttribute('href', '#last-seen')
  expect(document.getElementById('last-seen')).toHaveTextContent('欧甘版本')
  expect(list().getByRole('link', { name: '韩服更新' })).not.toHaveAttribute(
    'data-read'
  )
  const entry = list().getByRole('link', { name: posts[1].title })
  expect(entry.closest('li')).toHaveAttribute('id', 'last-seen')
  expect(entry).toHaveAttribute('data-read', 'true')
})

test('a row prioritizes the original banner and only falls back to artwork or icons if needed', () => {
  render(
    home([
      post('/art', '神秘工坊', { pageIcon: '🧶' }),
      post('/poster', '禁术炼金配装建议', { pageIcon: '🔮' }),
      post('/custom', '测试封面', { pageIcon: '/small.webp' })
    ])
  )
  const [art, poster, custom] = list().getAllByRole('listitem')
  expect(art.querySelector('img')).toHaveAttribute('src', '/cover.webp')
  fireEvent.error(art.querySelector('img'))
  expect(art.querySelector('img')).toBeNull()
  expect(art.querySelector('a span[aria-hidden]')).not.toBeEmptyDOMElement()
  expect(poster).not.toHaveTextContent('🔮')
  expect(custom.querySelectorAll('img')).toHaveLength(1)
  expect(custom.querySelector('img')).toHaveAttribute('src', '/cover.webp')
  fireEvent.error(poster.querySelector('img'))
  fireEvent.error(custom.querySelector('img'))
  expect(poster).toHaveTextContent('🔮')
  expect(custom.querySelector('img')).toHaveAttribute('src', '/small.webp')
})

test('tags lead to their own pages, a day appears once, and text mode omits the summary', () => {
  render(
    home([
      post('/kr', '【韩服】冬季成长季', {
        category: '活动',
        tags: ['活动', '韩服', '公会任务'],
        summary: '2026-12-9 限时奖励内容'
      }),
      post('/tw', '【台服】冬季成长季')
    ])
  )
  const rows = list().getAllByRole('listitem')
  expect(list().getAllByText('2026.12.09')).toHaveLength(1)
  expect(within(rows[0]).getByText('限时奖励内容')).toBeVisible()
  const tag = within(rows[0]).getByRole('link', { name: '公会任务' })
  expect(tag).toHaveAttribute('href', '/tag/' + encodeURIComponent('公会任务'))
  expect(tag.parentElement.closest('a')).toBeNull()
  expect(within(rows[0]).getAllByText('活动')).toHaveLength(1)
  fireEvent.click(list().getByRole('button', { name: '纯文字' }))
  expect(list().queryByText('限时奖励内容')).toBeNull()
  expect(list().getAllByRole('listitem')).toHaveLength(2)
})

test('restores a scroll position on the next visit without marking the index read', () => {
  const first = render(home())
  list().getByRole('list').getBoundingClientRect = () => ({ top: -190 })
  list().getAllByRole('listitem')[2].getBoundingClientRect = () => ({ top: 81 })
  fireEvent.scroll(window)
  fireEvent(window, new Event('pagehide'))
  expect(screen.queryByText('上次看到这里')).toBeNull()
  first.unmount()
  render(home())
  expect(document.getElementById('last-seen')).toHaveTextContent('布里列赫四王')
  expect(document.querySelector('[data-read]')).toBeNull()
})

test('bookmarks are separate from links and reading, survive reload and use the stable article id on detail', () => {
  const articles = [{ ...posts[0], id: 'abc-def' }, ...posts.slice(1)]
  const first = render(home(articles))
  const save = screen.getByRole('button', { name: '收藏文章 韩服更新' })
  expect(save.closest('a')).toBeNull()
  fireEvent.click(save)
  expect(save).toHaveAttribute('aria-pressed', 'true')
  expect(document.querySelector('[data-read]')).toBeNull()
  first.unmount()
  const again = render(home(articles))
  fireEvent.click(screen.getByRole('button', { name: /我的收藏，1 篇/ }))
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  expect(list().getByRole('link', { name: '韩服更新' })).toBeVisible()
  find('四王')
  expect(list().queryByRole('listitem')).toBeNull()
  find('布本')
  expect(list().getAllByRole('listitem')).toHaveLength(1)
  again.unmount()
  const article = render(
    <ArticleBookmark
      post={{ ...articles[0], href: '/renamed', id: 'abcdef' }}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: /取消收藏/ }))
  article.unmount()
  render(home(articles))
  fireEvent.click(screen.getByRole('button', { name: /我的收藏，0 篇/ }))
  expect(list().getByText(/点文章的书签/)).toBeVisible()
})

test('a new day always starts in the left column, including after a day with an odd number of posts', () => {
  render(
    home([
      post('/a', '第一天', { publishDate: Date.parse('2026-12-11') }),
      post('/b', '第二天', { publishDate: Date.parse('2026-12-10') }),
      ...posts,
      post('/c', '第四天', { publishDate: Date.parse('2026-12-08') })
    ])
  )
  fireEvent.click(list().getByRole('button', { name: '纯文字' }))
  const rows = list().getAllByRole('listitem')
  expect(rows.map(row => row.hasAttribute('data-day-start'))).toEqual([
    true,
    true,
    true,
    false,
    false,
    true
  ])
  expect(rows.filter(row => row.hasAttribute('data-right'))).toEqual([rows[3]])
  expect(rows.map(row => row.querySelector('time')?.textContent)).toEqual([
    '11 日',
    '10 日',
    '9 日',
    undefined,
    undefined,
    '8 日'
  ])
  fireEvent.click(list().getByRole('button', { name: '攻略' }))
  expect(document.querySelectorAll('[data-day-start]')).toHaveLength(4)
  expect(document.querySelector('[data-right]')).toBeNull()
})

test('text view labels months on the timeline and shows the date only once per day', () => {
  const old = post('/old', '冬季布本', {
    publishDate: Date.parse('2025-12-01')
  })
  const view = render(home([...posts, old]))
  fireEvent.click(screen.getByRole('button', { name: '纯文字' }))
  const rail = list().getByRole('navigation', { name: '文章时间轴' })
  const december = list().getByRole('list', { name: '2026 年 12 月' })
  const dates = december.querySelectorAll('time')
  expect(dates).toHaveLength(1)
  expect(dates[0]).toHaveAttribute('datetime', day)
  expect(list().queryByRole('heading', { name: '2026 年 12 月' })).toBeNull()
  const link = within(rail).getByRole('button', { name: '2025 年 12 月' })
  fireEvent.click(link)
  expect(link).toHaveAttribute('aria-current', 'location')
  expect(link).toHaveAttribute('data-distance', '0')
  expect(
    within(rail).getByRole('button', { name: '2026 年 12 月' })
  ).toHaveAttribute('data-distance', '1')
  const picker = list().getByRole('combobox', { name: '选择月份' })
  expect(picker).toHaveValue('1')
  fireEvent.change(picker, { target: { value: '0' } })
  expect(
    within(rail).getByRole('button', { name: '2026 年 12 月' })
  ).toHaveAttribute('aria-current', 'location')
  find('布本')
  expect(list().queryByRole('navigation')).toBeNull()
  expect(list().getAllByRole('listitem')).toHaveLength(4)
  expect(view.container.querySelector('li[data-href]')).toHaveAttribute(
    'data-href',
    '/boss'
  )
})

test('resuming follows the highlighted month even when the previous month is still visible', async () => {
  recordArticle('/old', day)
  render(
    home([
      ...posts,
      post('/old', '十一月记录', { publishDate: Date.parse('2026-11-06') })
    ])
  )
  fireEvent.click(list().getByRole('button', { name: '纯文字' }))
  const december = list().getByRole('list', { name: '2026 年 12 月' })
  const november = list().getByRole('list', { name: '2026 年 11 月' })
  const target = within(november).getByRole('listitem')
  december.parentElement.getBoundingClientRect = () => ({ top: -60 })
  november.parentElement.getBoundingClientRect = () => ({ top: 260 })
  target.getBoundingClientRect = () => ({ top: 315, bottom: 385 })
  const picker = list().getByRole('combobox', { name: '选择月份' })
  fireEvent.scroll(window)
  await waitFor(() => expect(picker).toHaveValue('0'))
  fireEvent.click(
    list().getByRole('link', { name: /上次看到这里 · 十一月记录/ })
  )
  await waitFor(() => expect(picker).toHaveValue('1'))
  recordArticle('/news', day)
  act(() => window.dispatchEvent(new Event('storage')))
  expect(target).toHaveAttribute('data-resumed')
  target.getBoundingClientRect = () => ({ top: 900, bottom: 970 })
  fireEvent.scroll(window)
  await waitFor(() => expect(picker).toHaveValue('0'))
})

test('storage can be disabled without preventing search and density changes', () => {
  const fail = () => {
    throw new Error('Storage disabled')
  }
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(fail)
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(fail)
  render(home())
  find('四王')
  fireEvent.click(screen.getByRole('button', { name: /收藏文章 布里列赫四王/ }))
  expect(list().getByText(/收藏仅在本页有效/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '纯文字' }))
  expect(list().getAllByRole('listitem')).toHaveLength(2)
  expect(list().getByRole('list').querySelector('img')).toBeNull()
  expect(() => recordArticle('/boss', day)).not.toThrow()
})
