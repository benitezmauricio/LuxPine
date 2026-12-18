import { useContext } from 'react'
import { LanguageContext, useCopy } from './i18n'
import type { Language } from './i18n'

export function LanguageSwitch({ onChange }: { onChange: (language: Language) => void }) {
  const language = useContext(LanguageContext)
  const t = useCopy()
  return (
    <div className="filters language-switch" role="group" aria-label={t.language}>
      {(['es', 'en'] as const).map(option => (
        <button type="button" key={option} lang={option} aria-pressed={language === option}
          onClick={() => onChange(option)}>{option.toUpperCase()}</button>
      ))}
    </div>
  )
}
