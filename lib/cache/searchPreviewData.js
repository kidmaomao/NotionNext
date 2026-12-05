const timestamp = Date.UTC(2026, 11, 4)
const examples = [
  ['阿尔卡纳觉醒入门', ['新手'], '这是一篇示例攻略，介绍觉醒前的准备事项。'],
  ['角色成长速查', ['觉醒'], '这是一张示例速查表。'],
  ['日常任务记录', ['任务'], '这篇示例正文提到了觉醒经验，适合测试全文搜索。'],
  ['周末活动整理', ['活动'], '示例活动条目中包含觉醒奖励，关键词只出现在正文里。'],
  ['技能搭配笔记', ['技能'], '这篇示例笔记在正文里记录了觉醒前后的技能搭配。'],
  ['装备养成清单', ['装备'], '这是一篇没有目标关键词的示例文章。']
]

const articles = examples.map(([title, tags], index) => {
  const slug = 'article/search-preview-' + (index + 1)
  return {
    id: 'cccccccc-cccc-cccc-cccc-' + String(index + 1).padStart(12, '0'),
    title,
    tags,
    slug,
    href: '/' + slug,
    category: '攻略',
    type: 'Post',
    status: 'Published',
    date: { start_date: '2026-12-04' },
    publishDate: timestamp,
    lastEditedDate: timestamp
  }
})

function previewSite() {
  return {
    NOTION_CONFIG: { THEME: 'simple', POSTS_PER_PAGE: 3, POST_LIST_STYLE: 'page' },
    siteInfo: {
      title: '洛奇记事本 · 搜索预览',
      description: '用示例文章体验搜索范围切换',
      icon: '',
      pageCover: ''
    },
    notice: null,
    allPages: articles,
    latestPosts: articles.slice(0, 3),
    allNavPages: [],
    allLinkPages: [],
    allMembers: [],
    allEvents: [],
    customNav: [],
    customMenu: [],
    tagOptions: [],
    categoryOptions: [{ name: '攻略', count: articles.length }],
    postCount: articles.length
  }
}

export function readSearchPreviewData(key) {
  if (process.env.VERCEL_ENV !== 'preview') return null
  const branch = process.env.VERCEL_GIT_COMMIT_REF
  if (branch && branch !== 'codex/noginogi-search-preview') return null

  if (key.startsWith('global_data_v2_') || key.startsWith('site_v2_')) {
    return JSON.parse(JSON.stringify(previewSite()))
  }

  const index = articles.findIndex(
    ({ id }) => key === 'page_block_' + id || key === 'page_block_' + id + '_' + timestamp
  )
  if (index < 0) return null

  const { id, title } = articles[index]
  const paragraph = 'dddddddd-dddd-dddd-dddd-' + String(index + 1).padStart(12, '0')
  return {
    block: {
      [id]: {
        value: {
          id,
          type: 'page',
          alive: true,
          content: [paragraph],
          properties: { title: [[title]] }
        }
      },
      [paragraph]: {
        value: {
          id: paragraph,
          type: 'text',
          alive: true,
          parent_id: id,
          parent_table: 'block',
          properties: { title: [[examples[index][2]]] }
        }
      }
    },
    collection: {},
    collection_view: {},
    collection_query: {},
    notion_user: {},
    signed_urls: {}
  }
}
