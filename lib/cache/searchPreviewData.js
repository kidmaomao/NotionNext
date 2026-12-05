const timestamp = Date.UTC(2026, 11, 4)
const examples = [
  ['阿尔卡纳觉醒入门', ['新手'], '这是一篇示例攻略，介绍觉醒前的准备事项。'],
  ['角色成长速查', ['觉醒'], '这是一张示例速查表。'],
  ['日常任务记录', ['任务'], '这篇示例正文提到了觉醒经验，适合测试全文搜索。'],
  ['周末活动整理', ['活动'], '示例活动条目中包含觉醒奖励，关键词只出现在正文里。'],
  ['技能搭配笔记', ['技能'], '这篇示例笔记在正文里记录了觉醒前后的技能搭配。'],
  ['装备养成清单', ['装备'], '这是一篇没有目标关键词的示例文章。'],
  ['觉醒前置任务清单', ['任务'], '示例任务清单列出了觉醒前需要核对的项目。'],
  ['新手成长计划', ['觉醒'], '这是一份按阶段整理的示例计划。'],
  ['觉醒材料整理', ['道具'], '这份示例记录用于演示标题命中。'],
  ['战斗练习安排', ['觉醒'], '这条示例记录用于演示标签命中。'],
  ['觉醒经验对照表', ['汇总'], '这份示例表格介绍了如何记录觉醒经验。'],
  ['组队活动备忘', ['觉醒'], '这份示例备忘录列出了组队前要核对的事项。'],
  ['成长路线笔记', ['养成'], '正文里的觉醒等级是这条示例的搜索词。'],
  ['角色任务进度', ['任务'], '这份示例记录在正文里列出了觉醒相关进度。'],
  ['每周练习记录', ['心得'], '练习结束后可以在这里记下觉醒经验的变化。'],
  ['活动兑换备忘', ['活动'], '这份示例正文用觉醒奖励演示跨页的高亮结果。']
]

const productionSite = 'https://www.noginogi.sbs'
const customMenu = [
  ['文章分类', '/#', 'fas fa-archive'],
  ['工具', '/tools', 'fas fa-folder'],
  ['链接', '/links', 'fas fa-link'],
  ['更新公告', '/updatenote', 'fa-solid fa-note-sticky'],
  ['反馈', '/feedback', 'fa-solid fa-circle-user']
].map(([name, path, icon]) => ({
  name,
  icon,
  href: productionSite + path,
  show: true,
  target: '_self'
}))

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
    NOTION_CONFIG: {
      THEME: 'simple',
      CUSTOM_MENU: true,
      POSTS_PER_PAGE: 12,
      POST_LIST_STYLE: 'page'
    },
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
    customMenu,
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
