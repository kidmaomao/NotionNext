import { render, screen } from '@testing-library/react'
import { MenuList } from '@/themes/simple/components/MenuList'

jest.mock('@/lib/config', () => ({ siteConfig: key => key === 'CUSTOM_MENU' }))
jest.mock('@/lib/global', () => ({
  useGlobal: () => ({ locale: { NAV: { SEARCH: '搜索' } } })
}))
jest.mock('next/router', () => ({
  useRouter: () => ({
    asPath: '/',
    events: { on: jest.fn(), off: jest.fn() }
  })
}))
jest.mock('@/components/SmartLink', () => {
  return function Link({ prefetch, ...props }) {
    return <a {...props} />
  }
})

test('keeps the tag and tools links while removing time and category links from every menu', () => {
  const customMenu = [
    { name: '文章分类', href: '/#', show: true },
    { name: '归档', href: '/archive/', show: true },
    { name: '按时间看', href: '/#timeline', show: true },
    { name: '工具', href: '/tools', show: true },
    {
      name: '浏览',
      show: true,
      subMenus: [
        { title: '文章分类', href: '/category' },
        { title: '按时间看', href: '/archive' },
        { title: '文章标签', href: '/tag' }
      ]
    }
  ]
  const { container } = render(<MenuList customMenu={customMenu} />)
  expect(screen.queryByText('按时间看')).toBeNull()
  expect(screen.queryByText('文章分类')).toBeNull()
  expect(
    container.querySelector('a[href^="/archive"],a[href="/category"]')
  ).toBeNull()
  for (const selector of ['.journal-nav-desktop', '.journal-nav-mobile']) {
    const nav = container.querySelector(selector)
    expect(nav.querySelectorAll('a[href="/tag"]')).toHaveLength(1)
    expect(nav.querySelector('a[href="/tools"]')).toHaveTextContent('工具')
  }
})
