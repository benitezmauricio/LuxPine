import { persist, stored } from './api'
import type { Audience, Story, StoryInput, Tone } from './stories'

type DemoStory = Story & { audience: Audience }
type SceneWords = [string, string, string]

function makeStory(
  id: string, slot: number, title: string, tone: string, audience: Audience,
  palette: string[], character: string, scenes: SceneWords[],
): DemoStory {
  return {
    id, title, theme: tone, audience, palette, character,
    tree_slot: slot, weather: 'Noche de invierno', ornament_color: palette[1],
    author_name: null, source: 'WEB', created_at: new Date().toISOString(),
    scenes: scenes.map(([narrative_text, visual_cue, mood], index) => ({
      narrative_text, visual_cue, mood, scene_order: index + 1,
    })),
  }
}

const samples = [
  makeStory('demo-la-estrella', 1, 'La estrella que se perdió', 'Mágico', 'infantil',
    ['#162a45', '#f2b956', '#f7e8b8'], 'Un zorrito curioso', [
      ['Una estrella se desprendió del cielo y cayó en la nieve. El zorrito la encontró tiritando bajo un pino.', 'Una luz dorada sobre la nieve azul del bosque', 'Curiosidad'],
      ['El zorro pidió ayuda a las luciérnagas. Juntas dibujaron un sendero luminoso hasta la loma más alta.', 'Luciérnagas entre pinos oscuros', 'Asombro'],
      ['Con un salto, la estrella volvió a su sitio. Desde entonces, su luz señala el camino a quienes vuelven a casa.', 'La loma bajo un cielo lleno de estrellas', 'Alegría'],
    ]),
  makeStory('demo-bufanda', 2, 'La bufanda de Inés', 'Nostálgico', 'grandes',
    ['#201c38', '#e0808d', '#f7c7a5'], 'Inés, la tejedora', [
      ['Inés encontró en un cajón una bufanda a medio tejer. Todavía tenía el perfume a madera de la casa de su abuela.', 'Una ventana empañada sobre una mesa de madera', 'Nostalgia'],
      ['En la plaza, alguien reconoció el dibujo de las puntadas. Trajo un ovillo y se sentó junto a Inés.', 'Una banca iluminada frente a las casas', 'Ternura'],
      ['Al llegar la medianoche, la bufanda pasó de mano en mano. Ninguna puntada era igual a otra, pero todas abrigaban.', 'El pueblo reunido bajo luces color ámbar', 'Calidez'],
    ]),
  makeStory('demo-farol', 3, 'El farol del último tren', 'Aventura', 'infantil',
    ['#122b38', '#79c5ad', '#e9cc7f'], 'Una guardabarreras y un perro', [
      ['El último tren tenía que llegar antes de la cena. Una ráfaga apagó el farol de la estación justo cuando empezó a nevar.', 'Una estación nevada al pie de la montaña', 'Inquietud'],
      ['Un perro apareció con una cinta brillante. La guardabarreras la colgó de poste en poste para que reflejara la luz de la locomotora.', 'Una senda brillante entre montañas', 'Ingenio'],
      ['El tren entró despacio. De su último vagón bajaron los músicos del pueblo con termos y un montón de pan dulce.', 'La estación encendida y sus vecinos reunidos', 'Fiesta'],
    ]),
  makeStory('demo-reloj', 4, 'Un minuto más de Navidad', 'Mágico', 'grandes',
    ['#192945', '#9fa9ee', '#eac674'], 'El relojero del pueblo', [
      ['Cada Nochebuena, el relojero oía doce campanadas y una pausa. Esa vez, la pausa duró exactamente un minuto.', 'Una torre de reloj bajo la luna', 'Misterio'],
      ['El pueblo entero se quedó inmóvil. Solo su hermano, que acababa de viajar desde lejos, siguió caminando hacia él.', 'Dos pasos bajo la nieve de la plaza', 'Reencuentro'],
      ['Cuando el reloj volvió a andar, ya habían tenido tiempo de abrazarse. El relojero nunca corrigió aquel pequeño atraso.', 'Dos siluetas delante del reloj encendido', 'Alivio'],
    ]),
  makeStory('demo-luciernagas', 5, 'El baile de las luciérnagas', 'Divertido', 'infantil',
    ['#1b2544', '#77b9eb', '#ffdf8e'], 'Luna y su tambor', [
      ['Luna quería tocar en la fiesta, pero su tambor hacía un ruido tan suave que solo lo oyó una luciérnaga.', 'Un tambor pequeño al borde del bosque', 'Ilusión'],
      ['La luciérnaga llamó a sus amigas. Cada una parpadeó siguiendo un golpe y, sin querer, comenzaron un baile.', 'Una ronda de luces al anochecer', 'Juego'],
      ['Ya nadie preguntó dónde estaba la música. Aplaudieron bajito y siguieron bailando hasta que salió la luna.', 'La plaza iluminada por luciérnagas', 'Alegría'],
    ]),
]

const DEMO_KEY = 'luxpine:demo-stories'

export function demoStories(): DemoStory[] {
  return [...samples, ...stored<DemoStory[]>(DEMO_KEY, [])]
}

const templates: Record<Tone, { palette: string[]; turn: string; ending: string }> = {
  Mágico: {
    palette: ['#1e2640', '#f1bd62', '#8ebedd'],
    turn: 'Una luz tibia salió de entre los pinos y dejó en la nieve un camino de estrellas diminutas.',
    ending: 'Al seguir el camino, todos se encontraron bajo el árbol del pueblo y compartieron su deseo de Navidad.',
  },
  Divertido: {
    palette: ['#23203d', '#de8692', '#f2cc83'],
    turn: 'Un perro confundió la cinta del regalo con su correa. Salió corriendo y la plaza terminó envuelta de punta a punta.',
    ending: 'Entre risas, los vecinos hicieron de aquella cinta la guirnalda más larga del pueblo.',
  },
  Nostálgico: {
    palette: ['#27243e', '#a99ddd', '#efb889'],
    turn: 'Alguien encendió el viejo farol y la plaza se pareció un instante al pueblo de sus recuerdos.',
    ending: 'Antes de volver a casa, prometieron repetir la caminata el próximo diciembre.',
  },
  Aventura: {
    palette: ['#16333e', '#76c8b2', '#f0cd7e'],
    turn: 'Una nevada borró las huellas. Guiándose por el sonido de las campanas, el grupo encontró un nuevo camino.',
    ending: 'Llegaron a la plaza justo cuando las luces se encendían. La aventura se convirtió en el cuento de aquella noche.',
  },
}

export function addDemoStory(input: StoryInput, existing: DemoStory[]): DemoStory {
  const { palette, turn, ending } = templates[input.tone]
  const title = input.title || input.idea.split(/\s+/).slice(0, 8).join(' ').replace(/[.!?]+$/, '').slice(0, 80)
  const story = makeStory(
    'demo-' + crypto.getRandomValues(new Uint32Array(2)).join('-'), Math.max(...existing.map(({ tree_slot }) => tree_slot)) + 1,
    title, input.tone, input.audience, palette, 'Una visita al pueblo de LuxPine', [
      [input.idea, 'Un sendero nevado al caer la noche', 'Curiosidad'],
      [turn, 'El bosque y sus luces entre la nieve', 'Sorpresa'],
      [ending, 'La plaza del pueblo junto al árbol encendido', 'Calidez'],
    ],
  )
  persist(DEMO_KEY, [...existing.slice(samples.length), story])
  return story
}
