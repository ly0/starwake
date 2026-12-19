package sim

import "fmt"

type paintSpec struct {
	Name                   string
	Need, Pattern          int
	Rough, Metal           float64
	Base, Band, Light, Jet string
}

func checkPaints() {
	if len(codex.Paints) == 0 || len(codex.Paints) > 256 || codex.Paints[0].Need != 0 || codex.Paints[0].Pattern != 0 {
		panic("bad paint manifest")
	}
	for i, p := range codex.Paints {
		if p.Name == "" || p.Need < 0 || p.Need >= len(titles) || p.Pattern < 0 || p.Pattern > 7 || p.Rough <= 0 || p.Rough > 1 || p.Metal < 0 || p.Metal > 1 {
			panic(fmt.Sprintf("invalid finish %d", i))
		}
		for _, s := range []string{p.Base, p.Band, p.Light, p.Jet} {
			if len(s) != 7 || s[0] != '#' {
				panic("invalid enamel")
			}
			for _, d := range s[1:] {
				if !(d >= '0' && d <= '9' || d >= 'a' && d <= 'f') {
					panic("invalid pigment")
				}
			}
		}
	}
}
func (c *career) canPaint(n int) bool {
	return n >= 0 && n < len(codex.Paints) && c.ribbons()&(1<<codex.Paints[n].Need) != 0
}
func (c *career) validPaint() bool {
	for id, paint := range c.Paints {
		if paint > 0 && (!c.owns(id) || !c.canPaint(int(paint))) {
			return false
		}
	}
	return true
}

// A livery is per hull. Preview takes place entirely on the client. Only a
// committed paint changes the public descriptor, at most once per second.
func (p *pilot) enamel(c Command, now int64) {
	if !p.Docked || !p.owns(c.Item) || !p.here(c.Item) || !p.canPaint(c.Value) {
		p.notice("请先停靠，并选择已拥有的舰体和已解锁的涂装")
		return
	}
	if int64(p.Paints[c.Item]) != c.Ref || int64(c.Value) == c.Ref {
		p.notice("涂装已经变更")
		return
	}
	if p.lastPaint != 0 && p.lastPaint >= now {
		p.notice("涂装固化中，请稍候")
		return
	}
	p.lastPaint = now
	p.Paints[c.Item] = uint8(c.Value)
	p.ship.Livery = int(p.Paints[p.Active])
	p.dirty()
	p.notice(codex.Hulls[c.Item].Name + " · 已换装「" + codex.Paints[c.Value].Name + "」")
}
