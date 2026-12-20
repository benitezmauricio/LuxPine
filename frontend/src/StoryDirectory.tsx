import { useContext, useEffect, useState } from 'react'
import { ChevronRight, Search, Shuffle } from 'lucide-react'
import { readStory } from './api'
import { Dialog } from './Dialogs'
import { LanguageContext, useCopy } from './i18n'
import type { Language } from './i18n'
import { LanguageSwitch } from './LanguageSwitch'
import { storyLabel } from './storyLabels'
import { audienceOf, displayStoryText } from './stories'
import type { AudienceFilter, Story, Summary } from './stories'
import { ornamentColor } from './WinterScene'

const audiences: AudienceFilter[] = ['todas', 'infantil', 'grandes']
const detailBatchSize = 4
type Metadata = Pick<Story, 'theme' | 'language'> & { translatedThemes: Partial<Record<Language, string>> }

function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function StoryDirectory({ base, stories, treeStories, status, onClose, onSelect, onLanguageChange }: {
  base: string
  stories: Summary[]
  treeStories: Summary[]
  status: 'checking' | 'live' | 'unavailable'
  onClose: () => void
  onSelect: (story: Summary) => void
  onLanguageChange: (language: Language) => void
}) {
  const t = useCopy()
  const language = useContext(LanguageContext)
  const [query, setQuery] = useState('')
  const [audience, setAudience] = useState<AudienceFilter>('todas')
  const [details, setDetails] = useState<Record<string, Metadata>>({})
  const [detailStatus, setDetailStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!stories.length) return
    const controller = new AbortController()
    const signal = controller.signal
    async function loadDetails() {
      if (signal.aborted) return
      setDetailStatus('loading')
      let failed = false
      // The list response has titles and audience only. Reuse the existing detail GET in small batches.
      for (let offset = 0; offset < stories.length; offset += detailBatchSize) {
        const batch = stories.slice(offset, offset + detailBatchSize)
        const results = await Promise.allSettled(batch.map(story => readStory(base, story.id, signal)))
        if (signal.aborted) return
        const entries: Record<string, Metadata> = {}
        for (const result of results) {
          if (result.status === 'rejected') {
            failed = true
            continue
          }
          const story = result.value
          entries[story.id] = {
            theme: displayStoryText(story.theme),
            language: story.language,
            translatedThemes: { es: story.translations?.es?.theme, en: story.translations?.en?.theme },
          }
        }
        setDetails(current => ({ ...current, ...entries }))
      }
      setDetailStatus(failed ? 'failed' : 'ready')
    }
    queueMicrotask(() => void loadDetails())
    return () => controller.abort()
  }, [base, stories, retry])

  const search = searchKey(query)
  const treeSlots = new Map(treeStories.map((story, index) => [story.id, index]))
  const results = stories.map((story, index) => {
    const metadata = details[story.id]
    const title = displayStoryText(story.translated_titles?.[language] ?? story.title)
    const theme = metadata ? metadata.translatedThemes[language] ||
      (metadata.language === language ? metadata.theme : storyLabel(metadata.theme, language)) : ''
    return {
      story, title, theme, original: metadata?.language, rawTheme: metadata?.theme ?? '',
      audience: audienceOf(story), color: ornamentColor(treeSlots.get(story.id) ?? index),
    }
  }).filter(item =>
    (audience === 'todas' || item.audience === audience) &&
    (!search || [item.title, item.story.title, item.theme, item.rawTheme].some(value => searchKey(value).includes(search))),
  )
  const themesLoading = stories.length > 0 && detailStatus === 'loading'
  const themesFailed = stories.length > 0 && detailStatus === 'failed'

  return (
    <Dialog title={t.directory} onClose={onClose} className="directory-dialog">
      <h2>{t.directory}</h2>
      <div className="directory-tools">
        <LanguageSwitch onChange={onLanguageChange} />
        <label className="directory-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label={t.directorySearch} placeholder={t.directorySearch} value={query}
            onChange={event => setQuery(event.target.value)} />
        </label>
        <div className="directory-actions">
          <div className="directory-filters" role="group" aria-label={t.filters}>
            {audiences.map(option => (
              <button type="button" key={option} aria-pressed={audience === option} onClick={() => setAudience(option)}>
                {option === 'todas' ? t.directoryAll : option === 'grandes' ? t.directoryAdults : t.infantil}
              </button>
            ))}
          </div>
          <button type="button" className="button-muted directory-surprise" disabled={!results.length}
            onClick={() => onSelect(results[Math.floor(Math.random() * results.length)].story)}>
            <Shuffle size={15} aria-hidden="true" />{t.directorySurprise}
          </button>
        </div>
      </div>
      <p className="directory-count" role="status">{t.directoryCount(results.length, stories.length)}</p>
      {themesLoading && <p className="directory-message" role="status">{t.directoryLoadingThemes}</p>}
      {themesFailed && <p className="directory-message" role="status">{t.directoryThemeError}{' '}
        <button type="button" onClick={() => setRetry(attempt => attempt + 1)}>{t.retry}</button>
      </p>}
      {results.length > 0 ? (
        <ul className="directory-results">
          {results.map(({ story, title, theme, original, audience: storyAudience, color }) => (
            <li key={story.id}>
              <button type="button" onClick={() => onSelect(story)}>
                <span className="directory-color" style={{ backgroundColor: color }} aria-hidden="true" />
                <span className="directory-item">
                  <strong>{title}</strong>
                  <small>{[t[storyAudience], theme, original?.toUpperCase()].filter(Boolean).join(' · ')}</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : status !== 'live' ? (
        <p className="directory-message" role="status">{status === 'checking' ? t.loading : t.loadError}</p>
      ) : !stories.length ? (
        <p className="directory-message" role="status">{t.directoryEmpty}</p>
      ) : !(search && themesLoading) && (
        <div className="directory-empty">
          <p>{t.directoryNoMatches}</p>
          <button type="button" className="button-muted" onClick={() => { setQuery(''); setAudience('todas') }}>
            {t.directoryReset}
          </button>
        </div>
      )}
    </Dialog>
  )
}
