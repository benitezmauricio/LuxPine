import storyArt from './assets/story-scenes.png'
import type { Story } from './stories'

const panels = [[0, 312], [312, 310], [622, 319]]
export { storyArt }

export function scenePanel(story: Story, index: number) {
  const [top, height] = panels[(story.tree_slot - 1 + index) % panels.length]
  return `0 ${top} 1672 ${height}`
}

export function prepareSceneImage(story: Story, index: number) {
  const image = new Image()
  const url = story.scenes[index]?.image_url
  if (url) image.onerror = () => {
    image.onerror = null
    image.src = storyArt
    void image.decode?.().catch(() => {})
  }
  image.src = url || storyArt
  void image.decode?.().catch(() => {})
}
