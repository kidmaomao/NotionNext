import { Moon, Sun } from '@/components/HeroIcons'
import { useGlobal } from '@/lib/global'

export default function NavModeButton() {
  const { isDarkMode, toggleDarkMode } = useGlobal()
  const label = isDarkMode ? '切换到日间模式' : '切换到夜间模式'
  return (
    <button
      type='button'
      className='journal-nav-mode'
      aria-label={label}
      title={label}
      onClick={toggleDarkMode}
    >
      {isDarkMode ? <Sun /> : <Moon />}
    </button>
  )
}
