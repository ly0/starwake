// Component demand is computed after every parent has posted its share.
// Only then may we use stock and round up to a manufacturing run.
const planetary = new WeakMap()
const lines = (inputs) => Object.entries(inputs).map(([id, q]) => [+id, q])

function colonies(book) {
  if (!planetary.has(book)) {
    const recipes = new Map()
    for (const plan of book.recipes || [])
      recipes.set(plan.item, {
        inputs: plan.need,
        units: plan.units,
        seconds: plan.seconds,
        planet: true,
      })
    planetary.set(book, recipes)
  }
  return planetary.get(book)
}

export function procurement(book, a, runs, stock = {}, expand = true, grow = false, buy = []) {
  const plants = colonies(book)
  const active = new Set(),
    seen = new Set(),
    order = []
  const select = new Set(buy)
  function visit(id) {
    if (active.has(id)) throw Error('生产链发生循环')
    if (seen.has(id)) return
    const part = book.articles[id - 5000]
    const route = part.fabrication
      ? {
          inputs: lines(part.fabrication.inputs),
          formula: part.fabrication.formula,
          units: part.batch[1],
          limit: part.batch[3],
          seconds: part.batch[0],
        }
      : plants.get(id)
    const make = !!(route && expand && (!route.planet || grow) && !select.has(id))
    active.add(id)
    if (make) {
      if (route.formula) visit(route.formula)
      for (const [k] of route.inputs) visit(k)
    }
    active.delete(id)
    seen.add(id)
    order.push({ id, route, make })
  }
  const needed = {}
  const post = (key, qty) => {
    const n = (needed[key] || 0) + qty
    if (!Number.isSafeInteger(n) || n < 1) throw Error('生产需求超出可计量上限')
    needed[key] = n
  }
  // Reuse a single plate for sequential lots, even if a shared upstream
  // reaction must be split into several jobs by its run limit.
  if (a.fabrication.formula) {
    visit(a.fabrication.formula)
    post(a.fabrication.formula, 1)
  }
  for (const [id, n] of lines(a.fabrication.inputs)) {
    post(id, n * runs)
    visit(id)
  }
  return order.reverse().flatMap(({ id, route, make }) => {
    const want = needed[id]
    if (!want) return []
    const have = Math.min(want, stock[id] || 0),
      lack = want - have
    const lots = make ? Math.ceil(lack / route.units) : 0
    if (lots) for (const [k, n] of route.inputs) post(k, lots * n)
    if (lots && route.formula) post(route.formula, 1)
    const orders = lots && route.limit ? Math.ceil(lots / route.limit) : 0
    return [
      {
        id,
        want,
        have,
        lack,
        make,
        lots,
        orders,
        extra: lots ? lots * route.units - lack : 0,
        seconds: lots ? lots * route.seconds : 0,
        reusable: book.articles[id - 5000].branch === 'recipe',
        planet: !!route?.planet,
        canMake: !!(route && expand && (!route.planet || grow)),
      },
    ]
  })
}
