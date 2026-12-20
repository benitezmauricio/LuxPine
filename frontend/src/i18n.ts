import { createContext, useContext } from 'react'

export type Language = 'es' | 'en'
const storageKey = 'luxpine:language'

export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'es' || saved === 'en') return saved
  } catch {
    // Storage may be unavailable.
  }
  return (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function saveLanguage(language: Language) {
  try { localStorage.setItem(storageKey, language) } catch { /* Storage may be unavailable. */ }
}

export const LanguageContext = createContext<Language>('en')

export const copy = {
  es: {
    language: 'Idioma', home: 'LuxPine, volver al inicio', tree: 'Árbol de Navidad',
    main: 'El pino de los cuentos', description: 'Leé cuentos navideños y colgá tu propia historia en el pino de LuxPine.',
    introSubtitle: 'Cuentos navideños de 3 escenas. Tocá una esfera para leer o la estrella para buscar.',
    introHelp: 'Cómo funciona LuxPine', introDismiss: 'Cerrar ayuda',
    introIdea: 'Escribí una idea en la web o', introAgent: 'probá en ASI:One',
    introOrnament: 'Elegí público y tema. Leé en ES o EN.',
    openDirectory: 'Abrir el directorio de historias', searchStories: 'Buscar historias', directory: 'Historias del pino',
    directorySearch: 'Buscar por título o temática', directoryAll: 'Todos', directoryAdults: 'Para grandes',
    directorySurprise: 'Sorprendeme', directoryCount: (n: number, total: number) => `${n} de ${total} ${total === 1 ? 'historia' : 'historias'}`,
    directoryLoadingThemes: 'Cargando temáticas…', directoryThemeError: 'Algunas temáticas no pudieron cargarse.',
    directoryEmpty: 'Todavía no hay historias en el pino.', directoryNoMatches: 'No encontramos historias con esos filtros.',
    directoryReset: 'Limpiar filtros', createChat: '¿Preferís crearla por chat?', openAgent: 'Abrir en ASI:One', agentAccount: '(requiere cuenta)',
    checking: 'Conectando…', live: 'Conectado a API', unavailable: 'Sin conexión',
    connectionCompact: { checking: 'API…', live: 'API', unavailable: 'Sin API' },
    changeApi: 'Cambiar la URL de la API', create: 'Crear nueva esfera', createAction: 'Crear nueva esfera', filters: 'Filtrar cuentos por público',
    todas: 'Todas', infantil: 'Infantil', grandes: 'Para grandes',
    loading: 'Cargando cuentos…', waking: 'El servidor gratuito puede tardar alrededor de un minuto en despertar. Seguimos intentando.',
    loadError: 'No pudimos cargar los cuentos. La conexión falló o se agotó el tiempo de espera.',
    disabled: 'Podés crear una esfera cuando se restablezca la conexión.', retry: 'Reintentar', soon: 'Próximamente',
    count: (n: number) => `${n} ${n === 1 ? 'esfera en el pino' : 'esferas en el pino'}`,
    readError: 'No pudimos abrir este cuento. Verificá la conexión o probá otra esfera.',
    invalidLink: 'Este enlace no corresponde a un cuento del pino actual.',
    read: (title: string) => 'Leer ' + title, pages: 'Páginas de esferas', prevPage: 'Página anterior', nextPage: 'Página siguiente',
    christmas: 'Navidad', merry: '¡Feliz Navidad!', days: 'd', hours: 'h',
    close: 'Cerrar', connection: 'Conexión con la API', connectionIntro: 'Ingresá la dirección de la API que carga y guarda los cuentos.',
    apiUrl: 'URL base del backend', invalidUrl: 'Ingresá una URL válida que empiece con http:// o https://, sin credenciales ni parámetros.',
    testConnection: 'Probar conexión', writeError: 'No pudimos confirmar el guardado. Cerrá el formulario y revisá el pino antes de volver a intentar.',
    createIntro: 'Compartí una idea y convertila en una historia para el pino.', storyLanguage: 'Idioma de la historia',
    title: 'Título', optional: 'opcional', titlePlaceholder: 'La estrella de la plaza',
    idea: 'Idea de la historia', ideaPlaceholder: 'Una noche, una estrella cayó en el patio de una casa…',
    theme: 'Temática', themes: { magical: 'Mágico', funny: 'Comedia', nostalgic: 'Nostalgia', adventure: 'Aventura', friendship: 'Amistad', mystery: 'Misterio' },
    customTheme: 'Escribir mi temática', customThemeChip: '+ Otra', themePlaceholder: 'Un misterio invernal',
    themeHint: 'Hasta 3 palabras y 28 caracteres.', audience: 'Público',
    creationProgress: 'Progreso de creación', writing: 'Escribiendo tu historia…', hang: 'Colgar en el pino', opening: 'Abriendo cuento…',
    illustrating: 'Ilustrando y guardando tu historia…', saving: 'Guardando tu historia…',
    translating: 'Traduciendo…', translated: 'Traducido',
    translationError: 'La traducción no está disponible. Podés seguir leyendo el cuento original.',
    scene: (n: number, total: number) => `Escena ${n} de ${total}`, scenes: 'Escenas del cuento',
    goScene: (n: number) => 'Ir a la escena ' + n, previous: 'Anterior', next: 'Siguiente', back: 'Volver al pino',
    mute: 'Silenciar música', unmute: 'Encender música', audioError: 'El audio no está disponible.',
    playlist: 'Playlist navideña', nextTrack: 'Siguiente pista', track: (n: number) => 'Pista ' + n,
  },
  en: {
    language: 'Language', home: 'LuxPine, go home', tree: 'Christmas tree',
    main: 'The story tree', description: 'Read Christmas stories and hang your own story on the LuxPine tree.',
    introSubtitle: '3-scene holiday stories. Tap an ornament to read or the star to search.',
    introHelp: 'How LuxPine works', introDismiss: 'Dismiss help',
    introIdea: 'Enter an idea on the web or', introAgent: 'try ASI:One',
    introOrnament: 'Pick an audience and theme. Read in ES or EN.',
    openDirectory: 'Open the story directory', searchStories: 'Search stories', directory: 'Stories on the tree',
    directorySearch: 'Search by title or theme', directoryAll: 'All', directoryAdults: 'Adults',
    directorySurprise: 'Surprise me', directoryCount: (n: number, total: number) => `${n} of ${total} ${total === 1 ? 'story' : 'stories'}`,
    directoryLoadingThemes: 'Loading themes…', directoryThemeError: 'Some themes couldn’t be loaded.',
    directoryEmpty: 'There are no stories on the tree yet.', directoryNoMatches: 'No stories match those filters.',
    directoryReset: 'Clear filters', createChat: 'Prefer chat?', openAgent: 'Open on ASI:One', agentAccount: '(account required)',
    checking: 'Connecting…', live: 'API connected', unavailable: 'Offline',
    connectionCompact: { checking: 'API…', live: 'API', unavailable: 'Offline' },
    changeApi: 'Change API URL', create: 'Create a new ornament', createAction: 'Create ornament', filters: 'Filter stories by audience',
    todas: 'All', infantil: 'Kids', grandes: 'For adults',
    loading: 'Loading stories…', waking: 'The free server can take about a minute to wake up. We’re still trying.',
    loadError: 'We couldn’t load the stories. The connection failed or timed out.',
    disabled: 'You can create an ornament once the connection is restored.', retry: 'Retry', soon: 'Coming soon',
    count: (n: number) => `${n} ${n === 1 ? 'ornament on the tree' : 'ornaments on the tree'}`,
    readError: 'We couldn’t open this story. Check the connection or try another ornament.',
    invalidLink: 'That link doesn’t match a story on the tree.',
    read: (title: string) => 'Read ' + title, pages: 'Ornament pages', prevPage: 'Previous page', nextPage: 'Next page',
    christmas: 'Christmas', merry: 'Merry Christmas!', days: 'd', hours: 'h',
    close: 'Close', connection: 'API connection', connectionIntro: 'Enter the URL of the API that loads and saves stories.',
    apiUrl: 'API base URL', invalidUrl: 'Enter a valid URL starting with http:// or https://, without credentials or parameters.',
    testConnection: 'Test connection', writeError: 'We couldn’t confirm your story was saved. Close the form and check the tree before trying again.',
    createIntro: 'Share an idea and turn it into a story for the tree.', storyLanguage: 'Story language',
    title: 'Title', optional: 'optional', titlePlaceholder: 'The Star in the Square',
    idea: 'Story idea', ideaPlaceholder: 'One night, a star fell into someone’s backyard…',
    theme: 'Theme', themes: { magical: 'Magical', funny: 'Comedy', nostalgic: 'Nostalgia', adventure: 'Adventure', friendship: 'Friendship', mystery: 'Mystery' },
    customTheme: 'Write my own theme', customThemeChip: '+ Custom', themePlaceholder: 'A winter mystery',
    themeHint: 'Up to 3 words and 28 characters.', audience: 'Audience',
    creationProgress: 'Story creation progress', writing: 'Writing your story…', hang: 'Hang it on the tree', opening: 'Opening story…',
    illustrating: 'Illustrating and saving your story…', saving: 'Saving your story…',
    translating: 'Translating…', translated: 'Translated',
    translationError: 'Translation is unavailable. You can keep reading the original story.',
    scene: (n: number, total: number) => `Scene ${n} of ${total}`, scenes: 'Story scenes',
    goScene: (n: number) => 'Go to scene ' + n, previous: 'Previous', next: 'Next', back: 'Back to the tree',
    mute: 'Mute music', unmute: 'Turn on music', audioError: 'Audio is unavailable.',
    playlist: 'Christmas playlist', nextTrack: 'Next track', track: (n: number) => 'Track ' + n,
  },
}

export function useCopy() {
  return copy[useContext(LanguageContext)]
}

export function originalLanguageLabel(original: Language, active: Language, translated: boolean): string {
  const suffix = translated && original !== active ? ' · ' + copy[active].translated : ''
  return 'Original: ' + original.toUpperCase() + suffix
}
