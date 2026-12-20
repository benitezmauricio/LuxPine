import type { Language } from './i18n'

const labels = [
  ['Mágico', 'Magical'], ['Comedia', 'Comedy'], ['Nostalgia', 'Nostalgia'], ['Aventura', 'Adventure'], ['Misterio', 'Mystery'],
  ['Aventura navideña', 'Christmas adventure'], ['comedia navideña', 'Christmas comedy'],
  ['fantasía navideña', 'Christmas fantasy'], ['misterio navideño', 'Christmas mystery'],
  ['magia navideña', 'Christmas magic'], ['drama navideño', 'Christmas drama'], ['nostalgia navideña', 'Christmas nostalgia'],
  ['amistad', 'friendship'], ['generosidad', 'generosity'], ['comunidad', 'community'],
]

const labelsByWord = new Map(labels.flatMap(pair => pair.map(label => [label.toLowerCase(), pair] as const)))

export function storyLabel(text: string, language: Language): string {
  return labelsByWord.get(text.trim().toLowerCase())?.[language === 'en' ? 1 : 0] ?? text
}
