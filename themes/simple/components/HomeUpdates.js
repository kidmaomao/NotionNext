import SmartLink from '@/components/SmartLink'
import Image from 'next/image'
import { useRef, useState } from 'react'
import Arrow from 'remixicon-react/ArrowRightUpLineIcon'
import Chat from 'remixicon-react/ChatSmile2LineIcon'
import Close from 'remixicon-react/CloseLineIcon'
import { noticeHeadline } from '../homepage'
import Announcement from './Announcement'
import styles from './HomeUpdates.module.css'

function Moment({ note }) {
  const lines = note.text.trim().split(/\r?\n+/)
  const numbered = line => /^[①-⑳]/.test(line.trim())
  const hasHeading =
    lines.length > 1 &&
    !numbered(lines[0]) &&
    lines[0].length <= 24 &&
    (numbered(lines[1]) || /\n\s*\n/.test(note.text))
  const items = hasHeading ? lines.slice(1) : lines
  const checklist = items.length > 1 && items.every(numbered)

  return (
    <article aria-label='最新说说' className={styles.moment}>
      <header>
        <h2>
          <Chat size={19} aria-hidden='true' />
          说说
        </h2>
        {hasHeading && <strong>{lines[0]}</strong>}
        <time dateTime={note.date}>
          {note.date.slice(5).replace('-', '.')}
          {note.time && ' ' + note.time}
        </time>
        <div className={styles.links}>
          {note.comments && (
            <SmartLink href={'/say#comments-' + note.anchor} prefetch={false}>
              评论
            </SmartLink>
          )}
          <SmartLink href='/say' prefetch={false}>
            全部说说 <Arrow size={15} aria-hidden='true' />
          </SmartLink>
        </div>
      </header>
      {checklist ? (
        <ol className={styles.checklist}>
          {items.map((item, i) => (
            <li key={i}>
              <span>{item.trim()[0]}</span> {item.trim().slice(1).trim()}{' '}
            </li>
          ))}
        </ol>
      ) : (
        <p>{hasHeading ? items.join('\n') : note.text.trim()}</p>
      )}
    </article>
  )
}

function Notice({ post }) {
  const dialog = useRef(null)
  const [opened, setOpened] = useState(false)
  const headline = noticeHeadline(post)
  return (
    <>
      <button
        type='button'
        aria-haspopup='dialog'
        className={styles.notice}
        onClick={() => {
          setOpened(true)
          dialog.current.showModal()
        }}
      >
        <strong>
          公告板 <Arrow size={17} aria-hidden='true' />
        </strong>
        {headline && <span>{headline}</span>}
        <Image
          src='/images/journal-bell.webp'
          width={88}
          height={88}
          alt=''
          unoptimized
        />
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label='公告板'
        onClick={event => {
          if (event.target === dialog.current) dialog.current.close()
        }}
      >
        <div>
          <button
            type='button'
            aria-label='关闭'
            onClick={() => dialog.current.close()}
          >
            <Close size={22} />
          </button>
          {opened && <Announcement post={post} />}
        </div>
      </dialog>
    </>
  )
}

export default function HomeUpdates({ note, notice }) {
  const showNote = Boolean(note?.text?.trim())
  const showNotice = Boolean(notice?.blockMap && !notice.password)
  if (!showNote && !showNotice) return null
  return (
    <div
      className={styles.updates}
      data-pair={(showNote && showNotice) || undefined}
    >
      {showNote && <Moment note={note} />}
      {showNotice && <Notice post={notice} />}
    </div>
  )
}
