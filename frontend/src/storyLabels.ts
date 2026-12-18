import type { Language } from './i18n'

const labels = [
  ['Aventura navideña', 'Christmas adventure'], ['comedia navideña', 'Christmas comedy'],
  ['fantasía navideña', 'Christmas fantasy'], ['misterio navideño', 'Christmas mystery'],
  ['amistad', 'friendship'], ['generosidad', 'generosity'], ['comunidad', 'community'],
  ['nevada suave', 'light snowfall'], ['noche despejada', 'clear night'],
  ['viento frío', 'cold wind'], ['llovizna de verano', 'summer drizzle'],
  ['esperanzado', 'hopeful'], ['intrigante', 'intriguing'], ['triunfante', 'triumphant'],
  ['asombro', 'wonder'], ['curiosidad', 'curiosity'], ['alegría', 'joy'], ['preocupación', 'worry'],
  ['ternura', 'tenderness'], ['gratitud', 'gratitude'], ['incertidumbre', 'uncertainty'],
  ['descubrimiento', 'discovery'], ['celebración', 'celebration'], ['irónico', 'ironic'],
  ['cómico', 'comical'], ['caótico', 'chaotic'], ['melancólico', 'melancholic'],
]

const labelsByWord = new Map(labels.flatMap(pair => pair.map(label => [label.toLowerCase(), pair] as const)))

export function storyLabel(text: string, language: Language): string {
  return labelsByWord.get(text.trim().toLowerCase())?.[language === 'en' ? 1 : 0] ?? text
}
