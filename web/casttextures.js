import * as T from 'three'

// Shared asynchronous texture handles for stations, freeports and the model viewer.
export let task, texture, cabin, street, lanes, label
export function ensureStock() {
  if (!task) {
    task = new Promise((resolve) => {
      texture = new T.TextureLoader().load(
        new URL('./media/yards/basalt.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      texture.anisotropy = 4
    })
  }
  if (!lanes) {
    lanes = new Promise((resolve) => {
      label = new T.TextureLoader().load(
        new URL('./media/yards/service.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      label.wrapS = label.wrapT = T.RepeatWrapping
      label.anisotropy = 4
      label.name = 'Coatings, task lamps and micro shadow'
    })
  }
  if (!street) {
    street = new Promise((resolve) => {
      cabin = new T.TextureLoader().load(
        new URL('./media/yards/windows.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      cabin.wrapS = cabin.wrapT = T.RepeatWrapping
      cabin.anisotropy = 4
      cabin.name = 'Habitation decks and glass'
    })
  }
}
export function plateStock() {
  ensureStock()
  return { texture, label, cabin, ready: Promise.all([task, lanes, street]) }
}
