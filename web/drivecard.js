// Shared entrance on the one-slot simulator and the shipyard's complete fit.
import { device } from './ui.js'
export const mobileParts = [3, 5, 17, 18, 19, 20]
export function driveCard(id, name) {
  const image = device(id, name)
  if (!mobileParts.includes(id)) return image
  return `<button type="button" class="inspect-drive" data-do="inspectDrive" data-drive="${id}" aria-haspopup="dialog" title="查看${name}的内部结构，比较装入前后的加速与滑行" aria-label="拆解预览　${name}">${image}<span>拆解预览</span></button>`
}
