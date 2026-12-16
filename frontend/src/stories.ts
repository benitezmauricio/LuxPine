export type Audience = 'infantil' | 'grandes'
export type AudienceFilter = Audience | 'todas'
export type Tone = 'Mágico' | 'Divertido' | 'Nostálgico' | 'Aventura'

export interface Summary {
  id: string
  title: string
  author_name: string | null
  ornament_color: string
  tree_slot: number
  source: 'WEB' | 'ASI_ONE'
}

export interface SceneDraft {
  narrative_text: string
  visual_cue: string
  mood: string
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
  scenes: (SceneDraft & { scene_order: number })[]
}

export interface StoryInput {
  title: string
  idea: string
  tone: Tone
  audience: Audience
}

export const audienceNames: Record<Audience, string> = { infantil: 'Infantil', grandes: 'Para grandes' }
export const tones: Tone[] = ['Mágico', 'Divertido', 'Nostálgico', 'Aventura']

export function displayStoryText(text: string) {
  return text.replace(/^\s*@agent1[a-z0-9]+[ \t]*[:–—-]?[ \t]*/gim, '')
    .replace(/[ \t]*@agent1[a-z0-9]+/gi, '').trim()
}
