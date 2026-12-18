export type Audience = 'infantil' | 'grandes'
export type AudienceFilter = Audience | 'todas'
import type { Language } from './i18n'

export type Tone = 'magical' | 'funny' | 'nostalgic' | 'adventure'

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

export interface SceneDraft {
  narrative_text: string
  visual_cue: string
  mood: string
  image_prompt?: string | null
}

export interface Draft {
  title: string
  ornament_color: string
  theme: string
  weather: string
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

export type Translation = Pick<Draft, 'title' | 'theme' | 'weather'> & { scenes: SceneDraft[] }
export interface StoryInput {
  title: string
  idea: string
  tone: Tone
  audience: Audience
}

export const tones: Tone[] = ['magical', 'funny', 'nostalgic', 'adventure']

export function displayStoryText(text: string) {
  return text.replace(/^\s*@agent1[a-z0-9]+[ \t]*[:–—-]?[ \t]*/gim, '')
    .replace(/[ \t]*@agent1[a-z0-9]+/gi, '').trim()
}
