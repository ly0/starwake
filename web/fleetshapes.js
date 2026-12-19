// Original top-down silhouettes, bow up. The smallest common target is 14px.
// The cut-outs are compound paths so identity/selection colours remain legible.
export const shipShapes = {
  pod: 'M12 4C7 4 5 10 6 14Q7 20 12 21Q17 20 18 14C19 10 17 4 12 4ZM12 7Q8 8 9 13H15Q16 8 12 7Z',
  shuttle: 'M12 4L15 12L20 15V18L12 16L4 18V15L9 12Z',
  corvette: 'M10 5H14L16 12L18 14V19L12 16L6 19V14L8 12Z',
  frigate: 'M12 2L16 12L20 9L18 18L14 17L12 21L10 17L6 18L4 9L8 12Z',
  interceptor: 'M12 2L14 13L22 19L14 18L12 21L10 18L2 19L10 13Z',
  scout: 'M10 3H14V12L12 16L10 12ZM3 6L8 12V16L12 19L16 16V12L21 6V16L12 22L3 16Z',
  covert: 'M12 2L22 20L12 15L2 20ZM12 8L9 14L12 12L15 14Z',
  repair: 'M9 3H15V9H21V15H15V21H9V15H3V9H9ZM10 10V14H14V10Z',
  destroyer: 'M10 2H14V13H17V7L21 12V20L14 17L12 22L10 17L3 20V12L7 7V13H10Z',
  cruiser: 'M12 1L21 13V21L15 18V21H9V18L3 21V13ZM12 7L9 14H15Z',
  combat: 'M12 1L19 10L22 9V17L16 15L12 7L8 15L2 17V9L5 10ZM12 12L20 21L12 19L4 21Z',
  battleship: 'M8 2H16L18 8L22 10V21L16 19V22H8V19L2 21V10L6 8ZM10 6H14V16H10Z',
  hauler: 'M8 3H16V7H8ZM5 9H19V20H5ZM11 11V18H13V11Z',
  cargo: 'M8 2H16L20 5V8H4V5ZM3 10H21V14H3ZM3 16H21V20L16 22H8L3 20Z',
  jump: 'M8 2H16L20 5V8H4V5ZM3 10H11L7 15H10L6 21H3ZM15 10H21V21H10L17 13H13Z',
  mine: 'M2 4L8 7V14L12 17L16 14V7L22 4V15L12 22L2 15ZM10 5H14V13H10Z',
  industry: 'M2 3L7 7V16H17V7L22 3V18L17 21H7L2 18ZM10 3H14V13H10Z',
  factory: 'M1 2L7 5V16H17V5L23 2V19L17 22H7L1 19ZM9 1H15V6H9ZM9 8H15V13H9Z',
  dread: 'M9 1H15V12H17V4L22 9V21L17 18L15 23H9L7 18L2 21V9L7 4V12H9Z',
  carrier: 'M1 5L7 2V18L1 21ZM9 6L12 2L15 6V20L12 23L9 20ZM17 2L23 5V21L17 18Z',
  auxiliary: 'M7 1H17V6H22V16L17 21H7L2 16V6H7ZM10 5V9H6V13H10V17H14V13H18V9H14V5Z',
  super: 'M1 4L7 1V16L1 19ZM9 2H15V14H9ZM17 1L23 4V19L17 16ZM9 16H15L20 22H4Z',
  titan: 'M12 0L22 6V17L12 24L2 17V6ZM12 4L6 9V15L12 20L18 15V9ZM12 6L15 12L12 18L9 12Z',
  sentinel: 'M12 2L21 6V13L12 22L3 13V6ZM12 6L6 9L12 13L18 9Z',
  patrol: 'M10 2H14V12H10ZM2 5L7 8V14L12 17L17 14V8L22 5V15L12 22L2 15Z',
  raider: 'M12 2L15 11L12 16L9 11ZM2 6L7 13L12 19L17 13L22 6L21 18L12 22L3 18Z',
  warden: 'M12 1L21 7V17L12 23L3 17V7ZM12 5L7 9V15L12 19L17 15V9ZM12 8L15 12L12 16L9 12Z',
}
export function silhouette(key, size) {
  // A short auxiliary tick marks service and autonomous vessels. A vacant
  // hull keeps its outline, but loses the solid fill.
  const mode = key[0],
    name = key.slice(2)
  if (!Object.hasOwn(shipShapes, name)) return ''
  const style =
    mode === 'v'
      ? 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"'
      : 'fill="currentColor" stroke="none"'
  const path = `<path d="${shipShapes[name]}" fill-rule="evenodd" ${style}/>`
  const art =
    mode === 'n'
      ? `<g transform="translate(.35 3) scale(.845)">${path}</g><path fill="currentColor" stroke="none" d="M17 0H24V3H17Z"/>`
      : path
  return `<svg aria-hidden="true" class="icon hull-symbol" width="${size}" height="${size}" viewBox="0 0 24 24">${art}</svg>`
}
