import * as T from 'three'
import { openLoft } from './loft.js'
import { shipModel } from './shipkeys.js'
import { systemOf } from './galaxy.js'
import { ticketOf } from './deepguide.js'
import { canMeasurePort } from './stationpass.js'

// The normal loft borrows the workshop's renderer. Outside, keep the live
// flight canvas in place and dispose this temporary context on close.
export function portScale(game, station) {
  if (!canMeasurePort(game, station) || document.querySelector('dialog[open]')) return
  const yard = station.kind === 'habitat'
  const ticket = yard && ticketOf(station)
  const site =
    ticket &&
    game.brief.citadels?.find(
      (x) => x.id === ticket && x.variant === station.variant && systemOf(x.port) === game.scene.sector.id,
    )
  const code = site ? 'c' + ticket : yard ? 'y' + station.variant : 'p' + (game.scene.sector.orbit || 0)
  return comparePort(game, game.self.class || 0, code)
}

export function comparePort(game, own, code, section = false) {
  if (document.querySelector('dialog.loft[open]')) return
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x030810, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const release = () => {
    renderer.dispose()
    renderer.forceContextLoss()
  }
  try {
    return openLoft(
      { renderer },
      game,
      {
        id: shipModel(own),
        fit: own === game.self.class ? game.self.fit || 0 : 0,
        paint: game.brief.career.paints?.[own] || 0,
        compare: code,
        section,
      },
      release,
    )
  } catch (error) {
    release()
    throw error
  }
}
