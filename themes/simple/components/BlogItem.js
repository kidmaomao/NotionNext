import SmartLink from '@/components/SmartLink'
import { BookmarkButton } from './ArticleBookmark'
import ArticleCover from './ArticleCover'
import Arrow from 'remixicon-react/ArrowRightSLineIcon'
import SearchMatch from './SearchMatch'
import styles from './BlogHome.module.css'

export function editDay(post) {
  // Dates in the journal follow the mainland server calendar (UTC+8).
  return new Date(post.edited + 8 * 3600000).toISOString().slice(0, 10)
}

export default function BlogItem({
  post,
  compact,
  status,
  edited,
  marker,
  resumed,
  bookmarks,
  dayIndex,
  keyword
}) {
  const searching = Boolean(keyword)
  const revised = edited || (!compact && status === 'updated')
  const date = revised ? editDay(post) : post.date
  const region = post.title.match(
    /^【((?:(?:国|韩|日|台|美|欧)服[、和]?)+)】\s*(?=\S)/
  )
  const tags = compact
    ? []
    : (post.tags || []).filter(
        tag => typeof tag === 'string' && tag && tag !== post.category
      )
  const extraRegions =
    !compact && region
      ? region[1].split(/[、和]/).filter(name => name && !tags.includes(name))
      : []
  const showDate = searching || (compact ? dayIndex === 0 : revised && !edited)
  return (
    <li
      className={styles.item}
      data-category={compact ? undefined : post.category}
      id={marker ? 'last-seen' : undefined}
      data-resumed={(marker && resumed) || undefined}
      data-day-start={(compact && dayIndex === 0) || undefined}
      data-right={(compact && !searching && dayIndex % 2 === 1) || undefined}
      data-href={post.href}
    >
      <SmartLink
        href={post.href}
        prefetch={false}
        aria-label={post.title}
        className={styles.article}
        data-read={status === 'read' || undefined}
      >
        {!compact && <ArticleCover post={post} />}
        <h3>
          {post.pinned && <em>置顶</em>}
          {status === 'updated' && <em>有更新</em>}
          <SearchMatch
            text={region ? post.title.slice(region[0].length) : post.title}
            keyword={keyword}
          />
          {compact && region && <small>{region[1]}</small>}
        </h3>
        {post.excerpt && (
          <span className={styles.excerpt}>
            <SearchMatch text={post.excerpt} keyword={keyword} />
          </span>
        )}
        {!compact && !post.excerpt && post.summary && (
          <span className={styles.summary}>{post.summary}</span>
        )}
        {compact && marker && (
          <span className={styles.marker}>上次看到这里</span>
        )}
        {!compact && (
          <Arrow className={styles.arrow} size={20} aria-hidden='true' />
        )}
      </SmartLink>
      <div className={styles.metadata}>
        {!compact && post.category && (
          <strong className={styles.category}>{post.category}</strong>
        )}
        {date && showDate && (
          <time dateTime={date}>
            {revised && !compact && '更新于 '}
            {compact && !searching
              ? Number(date.split('-')[2]) + ' 日'
              : date.replaceAll('-', '.')}
          </time>
        )}
        {extraRegions.map(name => (
          <span key={name} className={styles.tag}>
            <SearchMatch text={name} keyword={keyword} />
          </span>
        ))}
        {tags.map(tag => (
          <SmartLink
            key={tag}
            href={'/tag/' + encodeURIComponent(tag)}
            prefetch={false}
            className={styles.tag}
          >
            <SearchMatch text={tag} keyword={keyword} />
          </SmartLink>
        ))}
        {!compact && marker && (
          <span className={styles.marker}>上次看到这里</span>
        )}
        <BookmarkButton post={post} bookmarks={bookmarks} />
      </div>
    </li>
  )
}
