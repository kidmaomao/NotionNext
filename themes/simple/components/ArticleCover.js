import Image from 'next/image'
import { useState } from 'react'
import styles from './BlogHome.module.css'

// The four rows of journal-icons.webp, each used as a standalone cover.
const icons = {
  stones: [0, '#f6cf72'],
  music: [1, '#a9c8fe'],
  star: [2, '#b198fb'],
  yarn: [3, '#ffa4a4'],
  gift: [4, '#a78aea'],
  imp: [5, '#c0a1df'],
  tickets: [6, '#f6acbc'],
  computer: [7, '#96d9ef'],
  medal: [8, '#f8ce8f'],
  snow: [9, '#8bc8ff'],
  castle: [10, '#83befa'],
  shield: [11, '#92a3f1'],
  gem: [12, '#73dcca'],
  cards: [13, '#c3a7fb'],
  gate: [14, '#73dcca'],
  book: [15, '#a1bafb']
}

const emoji = {
  '🎼': 'music',
  '🌟': 'star',
  '✨': 'star',
  '🧵': 'yarn',
  '🧶': 'yarn',
  '🌙': 'gift',
  '🎁': 'gift',
  '👺': 'imp',
  '🎟': 'tickets',
  '🎫': 'tickets',
  '🖥': 'computer',
  '🏅': 'medal',
  '🥇': 'medal',
  '❄': 'snow',
  '🏰': 'castle',
  '🛡': 'shield',
  '🃏': 'cards',
  '📘': 'book',
  '📚': 'book'
}

const palette = {
  情报: '#b1cafa',
  汇总: '#93d9d7',
  活动: '#c9aff6',
  消费: '#f6b0c6',
  攻略: '#8cdace',
  心得: '#f5c289'
}

export function artwork(post) {
  const { title, category, icon = '' } = post
  let motif = emoji[icon.replaceAll('\uFE0F', '')]
  if (/欧甘词条/.test(title)) motif = 'stones'
  else if (/保护算法|减益/.test(title)) motif = 'shield'
  else if (/布里列赫四王/.test(title)) motif = 'gate'
  else if (/阿尔卡纳觉醒/.test(title)) motif = 'star'
  else if (/组合卡/.test(title)) motif = 'cards'
  else if (/神秘工坊/.test(title)) motif = 'yarn'
  else if (/爱琳之塔/.test(title)) motif = 'castle'
  else if (/宝石|精气|新圣水/.test(title)) motif = 'gem'
  else if (/释放卷/.test(title)) motif = 'book'
  if (motif) {
    const [cell, tint] = icons[motif]
    return { cell, tint }
  }
  return { tint: palette[category] || '#a4bce9' }
}

export default function ArticleCover({ post }) {
  const [failed, setFailed] = useState(false)
  const [iconFailed, setIconFailed] = useState(false)
  const { cover, icon } = post
  const fallback = artwork(post)
  const cell = fallback.cell ?? (!icon || iconFailed ? icons.book[0] : null)
  const custom = /^(https?:|data:|\/)/.test(icon)
  return (
    <span
      className={styles.cover}
      aria-hidden='true'
      style={{ '--tint': fallback.tint }}
    >
      {cover && !failed ? (
        <Image
          width={720}
          height={260}
          unoptimized
          src={cover}
          alt=''
          loading='lazy'
          decoding='async'
          onError={() => setFailed(true)}
        />
      ) : cell != null ? (
        <span
          className={styles.illustration}
          style={{
            backgroundPosition:
              ((cell % 4) * 100) / 3 +
              '% ' +
              (Math.floor(cell / 4) * 100) / 3 +
              '%'
          }}
        />
      ) : (
        icon &&
        !iconFailed && (
          <span className={styles.originalIcon}>
            {custom ? (
              <Image
                src={icon}
                alt=''
                width={104}
                height={104}
                unoptimized
                loading='lazy'
                decoding='async'
                onError={() => setIconFailed(true)}
              />
            ) : (
              icon
            )}
          </span>
        )
      )}
    </span>
  )
}
