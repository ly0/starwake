import { icon, num, escapeHTML as esc } from './icons.js'
import { good } from './ui.js'
import { maxUnits, freeUnits, selection, recipePlan, stillCurrent } from './holdplan.js'
import { orderRows, loadMeter, recipeHeading } from './holdview.js'

// The approval sheet owns a snapshot. A refresh can disable approval,
// never silently move the dialog onto a different berth or product.
export function holdConfirm(s, submit) {
  const el = document.createElement('dialog')
  el.id = 'holdConfirm'
  el.setAttribute('aria-labelledby', 'transferTitle')
  document.body.append(el)
  let current = null
  const q = (sel) => el.querySelector(sel)
  function close() {
    if (el.open) el.close()
    current = null
    el.replaceChildren()
  }
  function preview() {
    if (!current) return
    const { base, split, recipe } = current
    let order = current.order,
      invalid = ''
    if (split) {
      const qty = q('#splitUnits')
      if (!qty.checkValidity() || !Number.isSafeInteger(qty.valueAsNumber))
        invalid = '请输入 1 至 ' + qty.max + ' 的整数'
      order = selection(base, split.side, [split.i], invalid ? 0 : qty.valueAsNumber)
    }
    if (recipe) {
      order = recipePlan(base, s.catalog.recipes[recipe.id], recipe.count, q('#returnSurplus').checked)
      if (order.ready && !order.stow.lines.length) invalid = '随舰原料已备齐'
    }
    current.order = order
    current.invalid = invalid
    const message = current.stale ? '库存或停靠位置已变化，请取消并重新核对' : invalid || order.reason
    const body = q('.hold-breakdown')
    body.innerHTML = (split ? '' : orderRows(s, base, order)) + loadMeter(base, order.after)
    q('.hold-warning').textContent =
      message ||
      [
        order.unload ? '卸下 ' + num(order.unload) + ' m³' : '',
        order.load ? '装船 ' + num(order.load) + ' m³' : '',
      ]
        .filter(Boolean)
        .join('　·　')
    q('.hold-warning').classList.toggle('is-bad', !!message)
    q('[type=submit]').disabled = !!message
  }
  function open(base, { split, recipe, order }) {
    if (el.open) close()
    current = { base, split, recipe, order, stale: false }
    const title = recipe ? '按蓝图备料' : split ? '拆分货物' : '整批装卸'
    const input = split ? maxUnits(base, split.side, split.i) : 0
    const ship = split?.side === 'ship'
    el.innerHTML = `<form>
      <header>${icon(recipe ? 'industry' : 'cargo', 19)}<h2 id="transferTitle">${title}</h2><button type="button" aria-label="关闭" data-cancel>${icon('close', 18)}</button></header>
      <div class="transfer-body">
        ${recipe ? recipeHeading(s, recipe.id, recipe.count) : ''}
        ${
          split
            ? `<div class="hold-product">${good(split.i)}<strong>${esc(s.catalog.goods[split.i].name)}</strong><span>可用 ${num(freeUnits(base, split.side, split.i))}</span></div>
        <div class="hold-pieces"><label for="splitUnits">${ship ? '存入本港' : '装船'}</label>
          <input id="splitUnits" inputmode="numeric" type="number" min="1" step="1" max="${input}" required value="${input}" autocomplete="off">
          <button type="button" data-factor="2">一半</button><button type="button" data-factor="1">最大</button></div>`
            : ''
        }
        <div class="hold-breakdown"></div>
        ${
          recipe
            ? `<label class="hold-return"><input type="checkbox" id="returnSurplus">将超出本批需求的可用物资存回本港</label>
          <small>只转移清单内的材料。制造、采购与付款仍需分别确认。</small>`
            : ''
        }
        <output class="hold-warning" aria-live="polite"></output>
      </div>
      <footer><button class="btn" type="button" data-cancel>取消</button>
      <button type="submit" class="hold-primary">${recipe ? '按清单调货' : split ? '确定数量' : '确认装卸'}</button></footer>
    </form>`
    preview()
    el.showModal()
    if (split) {
      q('#splitUnits').focus()
      q('#splitUnits').select()
    } else q('footer [data-cancel]').focus()
  }
  el.addEventListener('input', preview)
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-cancel]')) return close()
    const factor = e.target.closest('[data-factor]')?.dataset.factor
    if (factor && current?.split) {
      const input = q('#splitUnits')
      input.value = Math.max(1, Math.floor(+input.max / +factor))
      preview()
      input.focus()
      input.select()
    }
  })
  el.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  el.addEventListener('submit', (e) => {
    e.preventDefault()
    if (!current) return
    preview()
    if (current.stale || current.invalid || current.order.reason) return
    const { order } = current
    close()
    submit(order)
  })
  function sync(v) {
    if (!current || current.stale) return
    const b = current.base
    if (
      !v ||
      !stillCurrent(current.order, v) ||
      (current.recipe && b.vault.some((n, i) => n !== v.vault[i]))
    ) {
      current.stale = true
      preview()
    }
  }
  return { open, close, sync, active: () => el.open }
}
