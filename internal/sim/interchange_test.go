package sim

import (
	"bufio"
	"encoding/binary"
	"io"
	"math"
	"os"
	"testing"
)

// Check the local ray at every published server tick, in both directions.
// The optional binary comparison stream is read only by the JS test.
func TestInterchangeProfiles(t *testing.T) {
	var dest io.Writer = io.Discard
	if name := os.Getenv("SW_CHORD_OUTPUT"); name != "" {
		f, err := os.OpenFile(name, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		dest = f
	}
	writer := bufio.NewWriter(dest)
	n := 0
	for id, s := range geo.Stars {
		for _, from := range s.Gates {
			host := s.Ways[from][2]
			if host == 0 {
				continue
			}
			for _, to := range s.Gates {
				if from == to || s.Ways[to][2] != host {
					continue
				}
				if exitAt(id, from) == exitAt(id, to) || exitAt(id, to) < 0 {
					t.Fatal(id, from, to)
				}
				a, b := waySpace(id, from), waySpace(id, to)
				diff := b.sub(a)
				distance := diff.length()
				body := s.Bodies[host-1]
				center := axis3{float64(body[0]), float64(body[1]), float64(body[2])}
				// Legacy scheduled packets still use their published 16 ticks.
				frames := timetableTicks(id, from, to, 0)
				if distance < 12000 || frames != 16 {
					t.Fatal(id, distance, frames)
				}
				closest := center.sub(a).dot(diff) / diff.dot(diff)
				clearance := a.add(diff.mul(closest)).sub(center).length()
				if closest <= 0 || closest >= 1 || clearance < 1.2*float64(body[3]) {
					t.Fatal(id, from, to, closest, clearance)
				}
				for hull := range geo.WarpSpeed {
					if timetableTicks(id, from, to, hull) != frames {
						t.Fatal(id, hull)
					}
				}
				for _, hull := range []int{0, 8, 152, capsuleClass} {
					f := nominalCourse(id, from, to, hull)
					if f == nil || f.Coast > 1e-6 || f.Ticks <= frames || f.Ticks != transitTime(id, to, from, hull) {
						t.Fatal("invalid ramp", id, from, to, hull, f)
					}
					part := 0.
					for i := 1; i <= f.Ticks; i++ {
						now := f.fraction(float64(i)/float64(f.Ticks), distance*1000)
						if now <= part || now > 1 || (now-part)*distance*1000 > f.Peak*.2+.01 {
							t.Fatal("short course", id, hull, i, part, now)
						}
						part = now
					}
				}
				var last float64
				for frame := 0; frame <= frames; frame++ {
					part := float64(frame) / float64(frames)
					p := transitPosition(id, from, to, 0, frames, part)
					r := transitPosition(id, to, from, 7, frames, 1-part)
					d := p.sub(a).length()
					if p.sub(r).length() > .00002 || math.Abs(p.sub(b).length()+d-distance) > .00002 ||
						frame > 0 && (d <= last || d-last > distance*.2/1.92+.00002) {
						t.Fatal(id, from, to, frame, d, last)
					}
					last = d
					// The camera uses player movement, while ferries keep the
					// symmetric timetable. Compare the two laws independently
					// on the same set of normalized observation times.
					flight := nominalCourse(id, from, to, frame%8)
					u := flight.fraction(part, distance*1000)
					ship := (foldTrack{from: a, to: b}).at(u)
					if err := binary.Write(writer, binary.LittleEndian, [4]float64{p.x, p.y, p.z, u}); err != nil {
						t.Fatal(err)
					}
					if err := binary.Write(writer, binary.LittleEndian, [3]float64{ship.x, ship.y, ship.z}); err != nil {
						t.Fatal(err)
					}
					n++
				}
			}
		}
	}
	if n != 3302*17 {
		t.Fatal(n)
	}
	if err := writer.Flush(); err != nil {
		t.Fatal(err)
	}
}
