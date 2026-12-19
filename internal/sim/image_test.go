package sim

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"strconv"
	"sync"
	"testing"
)

func readImage(t testing.TB, im *Image) []byte {
	t.Helper()
	var dst bytes.Buffer
	buf := bufio.NewWriterSize(&dst, 512)
	if err := im.WriteWorld(buf); err != nil {
		t.Fatal(err)
	}
	if err := buf.Flush(); err != nil {
		t.Fatal(err)
	}
	return dst.Bytes()
}
func TestStreamingWorldParity(t *testing.T) {
	w := New()
	verify := func() {
		im := w.Capture()
		if !bytes.Equal(readImage(t, im), im.ledger.encode()) {
			t.Fatal("ledger differs from encoding/json")
		}
	}
	verify()
	h := &w.hub
	s := &h.Network
	s.Personal["a"] = &addressBook{Letters: []dispatch{{Text: "<引擎> 🛰\u2028换行"}}, Contacts: []string{"b"}}
	s.Rosters["a"] = 2
	h.Packages = map[int64]waybill{1: {}}
	verify()
	m := &h.Markets
	for _, i := range []int{2, 40, 100, 12, 3} {
		v := m.exchange(i, 1234)
		v.tick(2, printTick{1291, 17, 2, "sell"})
		v.Orders = []*order{{ID: 2, Owner: "b", Name: "日出&落潮\n", Side: "sell", Price: 10}}
		v.Facilities[0] = 12348
	}
	verify()
	for _, id := range []string{"a", "b", "<test>", "a\u2028b", "雪星", "星潮"} {
		a := m.account(id)
		a.note(receipt{Trade: 2, Amount: 80})
		a.at(2).Items[0] = 8
		a.Open[3] = 2
	}
	verify()
	m.Venues = nil
	verify()
}

func TestJournalMultipleReadersAcrossRollover(t *testing.T) {
	r := berth(t)
	type frozen struct {
		im   *Image
		want []byte
	}
	images := []frozen{}
	for n := 0; n <= journalLimit; n++ {
		r.p.write(r.now+int64(n), "带有 <星> 的记录", n)
		if n%11 == 1 || n >= journalLimit-3 {
			want := r.Save(r.p.ID)
			images = append(images, frozen{r.Capture(), want}, frozen{r.Capture(), want})
		}
	}
	var wg sync.WaitGroup
	begin := make(chan struct{})
	for _, img := range images {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-begin
			var dst bytes.Buffer
			enc := json.NewEncoder(&dst)
			for range 30 {
				dst.Reset()
				ok, err := img.im.EncodePilot("captain", enc)
				if !ok || err != nil || !bytes.Equal(bytes.TrimSpace(dst.Bytes()), img.want) {
					t.Error("journal changed after freeze", err)
					return
				}
			}
			if ok, err := img.im.EncodePilot("offline", enc); ok || err != nil {
				t.Error("offline record")
			}
		}()
	}
	close(begin)
	for n := 0; n < 3500; n++ {
		r.p.write(r.now+int64(n), "返航", n)
		if n%100 == 0 {
			r.Capture()
		}
	}
	wg.Wait()
}

func TestExchangeCutVsDisconnect(t *testing.T) {
	r := berth(t)
	a := r.seller(t, "seller", ice, 40)
	r.offer(a, "sell", ice, 40, 300)
	// Cut A includes the resting order and the seller before disconnect.
	before := r.Capture()
	saved := r.Leave(a.ID)
	r.offer(r.p, "buy", ice, 10, 303)
	// Cut B contains the same offline seller and a partial fill. The seller
	// is now represented by a normalized offline profile plus ledger proceeds.
	partial := r.Capture()
	if err := r.Join(a.ID, a.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	r.offer(r.p, "buy", ice, 30, 300)
	r.Command(a.ID, Command{Op: "settle"})
	r.Command(r.p.ID, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
	after := r.Capture()
	for _, x := range []struct {
		im      *Image
		bought  int
		offline bool
	}{{before, 0, false}, {partial, 10, true}, {after, 40, false}} {
		w := New()
		w.now = r.World.now
		if err := w.Restore(readImage(t, x.im), map[string]string{a.ID: a.ID, r.p.ID: r.p.ID}); err != nil {
			t.Fatal(err)
		}
		for _, id := range []string{a.ID, r.p.ID} {
			var b bytes.Buffer
			ok, err := x.im.EncodePilot(id, json.NewEncoder(&b))
			if err != nil || !ok != (id == a.ID && x.offline) {
				t.Fatal("cut membership", ok, err)
			}
			data := b.Bytes()
			if !ok {
				data = saved
			}
			if err = w.Join(id, id, 0, data); err != nil {
				t.Fatal(err)
			}
		}
		for _, id := range []string{a.ID, r.p.ID} {
			w.Command(id, Command{Op: "cancel", Ref: 1})
			w.Command(id, Command{Op: "settle"})
			w.Command(id, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
		}
		buyer, seller := w.registry[r.p.ID], w.registry[a.ID]
		if buyer.Items[ice] != x.bought || seller.Items[ice] != 40-x.bought || seller.Credits != 28500+300*x.bought || buyer.Credits+seller.Credits != 57000 {
			t.Fatalf("bought=%d stock=%d,%d cash=%d,%d", x.bought, buyer.Items[ice], seller.Items[ice], buyer.Credits, seller.Credits)
		}
	}
}
func BenchmarkLedgerEncoding(b *testing.B) {
	w := New()
	for i := 0; i < 4096; i++ {
		a := w.hub.Markets.account("u" + strconv.Itoa(i))
		a.at(0).Items[ice] = 400
		for k := int64(0); k < 48; k++ {
			a.note(receipt{Trade: k, At: 1800000000, Price: 300, Amount: 600, Side: "buy"})
		}
	}
	im := w.Capture()
	size := int64(len(im.ledger.encode()))
	b.Run("whole", func(b *testing.B) {
		b.SetBytes(size)
		for b.Loop() {
			im.ledger.encode()
		}
	})
	b.Run("stream", func(b *testing.B) {
		dst := bufio.NewWriterSize(io.Discard, 256<<10)
		b.SetBytes(size)
		for b.Loop() {
			if err := im.WriteWorld(dst); err != nil {
				b.Fatal(err)
			}
			dst.Flush()
		}
	})
}
