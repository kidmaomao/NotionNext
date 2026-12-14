import { Fragment } from 'react'
import { toFeedArticle } from '../homepage'
import { readingState, useReading } from '../reading'
import { useBookmarks } from './ArticleBookmark'
import BlogItem, { editDay } from './BlogItem'
import ArticleTimeline from './ArticleTimeline'
import styles from './BlogHome.module.css'

export default function ArticleList({
  articles,
  compact,
  keyword,
  marker,
  resumed,
  bookmarks,
  versions,
  edited,
  grid,
  renderAd,
  animate
}) {
  const dateOf = edited ? editDay : post => post.date
  const adIndices =
    !compact && renderAd && new Map(articles.map((post, i) => [post, i]))
  function entry(post, dayIndex) {
    const state = readingState(post, versions)
    const item = (
      <BlogItem
        key={post.href}
        post={post}
        compact={compact}
        marker={marker === post}
        resumed={resumed === post.href}
        bookmarks={bookmarks}
        status={state}
        edited={edited}
        dayIndex={dayIndex}
        keyword={keyword}
      />
    )
    const ad = adIndices && renderAd(adIndices.get(post))
    return ad ? (
      <Fragment key={post.href}>
        <li>{ad}</li>
        {item}
      </Fragment>
    ) : (
      item
    )
  }

  return (
    <div className={compact ? styles.journal : styles.cards} ref={grid}>
      <ArticleTimeline
        articles={articles}
        compact={compact}
        animate={animate}
        edited={edited}
        dateOf={dateOf}
        renderEntry={entry}
        searching={Boolean(keyword)}
      />
    </div>
  )
}

// Keep search relevance and body excerpts intact when adapting raw result pages.
function searchArticle(post, keyword, textView) {
  const article = toFeedArticle(post)
  if (keyword && !post.password) {
    const term = keyword.toLowerCase()
    const excerpt = post.results?.find(
      line => typeof line === 'string' && line.toLowerCase().includes(term)
    )
    const tag = article.tags.find(
      name => typeof name === 'string' && name.toLowerCase().includes(term)
    )
    article.excerpt =
      excerpt ||
      (textView && tag && !article.title.toLowerCase().includes(term)
        ? '#' + tag
        : '')
  }
  return article
}

export function ArticleResults({
  topicPosts,
  posts,
  textView,
  keyword,
  renderAd
}) {
  const bookmarks = useBookmarks()
  const { versions } = useReading()
  const articles =
    topicPosts || posts.map(post => searchArticle(post, keyword, textView))
  return (
    <div className={styles.feed}>
      {bookmarks.temporary && (
        <p role='status'>浏览器未能保存，收藏仅在本页有效。</p>
      )}
      <ArticleList
        articles={articles}
        compact={textView}
        keyword={keyword}
        bookmarks={bookmarks}
        versions={versions}
        renderAd={renderAd}
        animate={Boolean(topicPosts)}
      />
    </div>
  )
}
