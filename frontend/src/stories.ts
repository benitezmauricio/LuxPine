export type Audience = 'infantil' | 'grandes'
export type AudienceFilter = Audience | 'todas'
import type { Language } from './i18n'

export type Tone = 'magical' | 'funny' | 'nostalgic' | 'adventure'
export type ThemePreset = Tone | 'friendship' | 'mystery'

export interface Summary {
  id: string
  title: string
  author_name: string | null
  ornament_color: string
  tree_slot: number
  source: 'WEB' | 'ASI_ONE'
  audience?: 'kids' | 'adults' | null
  translated_titles?: Partial<Record<Language, string>>
}

export function audienceOf(story: Summary): Audience {
  return story.audience === 'adults' ? 'grandes' : 'infantil'
}

export interface SceneDraft {
  narrative_text: string
  visual_cue: string
  image_prompt?: string | null
}

export interface Draft {
  title: string
  ornament_color: string
  theme: string
  palette: string[]
  character: string
  scenes: SceneDraft[]
}

export interface Story extends Summary, Draft {
  created_at: string
  language?: Language | null
  translations?: Partial<Record<Language, Translation>> | null
  scenes: (SceneDraft & { scene_order: number; image_url?: string | null })[]
}

export type Translation = Pick<Draft, 'title' | 'theme'> & { scenes: SceneDraft[] }
export interface StoryInput {
  title: string
  idea: string
  theme: string
  tone?: Tone
  audience: Audience
}

export const themesByAudience: Record<Audience, readonly ThemePreset[]> = {
  infantil: ['magical', 'adventure', 'friendship'],
  grandes: ['funny', 'nostalgic', 'mystery', 'adventure'],
}

export function displayStoryText(text: string) {
  return text.replace(/^\s*@agent1[a-z0-9]+[ \t]*[:–—-]?[ \t]*/gim, '')
    .replace(/[ \t]*@agent1[a-z0-9]+/gi, '').trim()
}
