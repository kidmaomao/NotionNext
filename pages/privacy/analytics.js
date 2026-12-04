import Head from 'next/head'
import Link from 'next/link'
export default function AnalyticsNotice() {
  return (
    <main
      style={{
        maxWidth: 760,
        margin: '60px auto',
        padding: '32px',
        lineHeight: 1.9,
        color: '#d4efff',
        background: '#1f252e',
        borderRadius: 24
      }}
    >
      <Head>
        <title>文章浏览计数说明 | 洛奇记事本</title>
        <meta name='color-scheme' content='dark' />
        <style>{'body { background: #15191f; }'}</style>
      </Head>
      <Link href='/'>← 返回网站</Link>
      <h1 style={{ fontSize: 30, fontWeight: 700, margin: '24px 0' }}>
        文章浏览计数说明
      </h1>
      <p>
        文章打开时会更新浏览次数。同一天内，同一浏览器重复打开同一篇文章，五分钟内只计一次。
      </p>
      <p>
        浏览器本地保存一个随机标识。服务器用经过散列处理的标识和网络信息做短期去重及限流，文章累计浏览次数保存在数据库中。
      </p>
      <p>此前保存的访问明细沿用原有的 90 天过期设置。</p>
    </main>
  )
}
AnalyticsNotice.standalone = true
