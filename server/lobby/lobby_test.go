package lobby

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"scheisskopf/arschloch"
	"scheisskopf/durak"
	"scheisskopf/game"
)

// tester spielt einen echten Client über WebSocket.
type tester struct {
	t      *testing.T
	ws     *websocket.Conn
	room   *roomInfo
	view   *view
	event  string
	errs   []string
	list   []listedRoom
	emotes []string
}

type incoming struct {
	Type, Message string
	Room          *roomInfo
	Rooms         []listedRoom
	View          *view
	Event         map[string]any
	Seat          int
	Name, Emote   string
}

func setup(t *testing.T) (*Hub, string) {
	h := NewHub()
	h.Scale, h.Grace = 0.002, 60*time.Millisecond
	s := httptest.NewServer(h)
	t.Cleanup(s.Close)
	return h, "ws" + strings.TrimPrefix(s.URL, "http")
}

func dial(t *testing.T, url, name string) *tester {
	t.Helper()
	ws, _, err := websocket.Dial(t.Context(), url, nil)
	if err != nil {
		t.Fatal(err)
	}
	ws.SetReadLimit(1 << 20)
	t.Cleanup(func() { ws.CloseNow() })
	c := &tester{t: t, ws: ws}
	c.send(`{"type":"hello","name":"` + name + `","token":"token-token-token-` + strings.ReplaceAll(name, "ü", "ue") + `"}`)
	return c
}

func (c *tester) send(s string) {
	c.ws.Write(context.Background(), websocket.MessageText, []byte(s))
}

// next liest eine Nachricht. false bei Verbindungsende.
func (c *tester) next() bool {
	ctx, done := context.WithTimeout(context.Background(), 15*time.Second)
	defer done()
	_, b, err := c.ws.Read(ctx)
	if err != nil {
		return false
	}
	var m incoming
	if err := json.Unmarshal(b, &m); err != nil {
		c.t.Error(err)
	}
	c.event = ""
	switch m.Type {
	case "room":
		c.room = m.Room
	case "rooms":
		c.list = m.Rooms
	case "emote":
		c.emotes = append(c.emotes, fmt.Sprint(m.Seat, m.Name, m.Emote))
	case "error":
		c.errs = append(c.errs, m.Message)
	case "update":
		c.view = m.View
		c.event, _ = m.Event["type"].(string)
		c.noSecrets()
	}
	return true
}

func (c *tester) until(what string, ok func() bool) {
	c.t.Helper()
	for !ok() {
		if !c.next() {
			c.t.Fatalf("Verbindung weg beim Warten auf: %s (Fehler: %v)", what, c.errs)
		}
	}
}

func (c *tester) wantErr(want error) {
	c.t.Helper()
	n := len(c.errs)
	c.until(want.Error(), func() bool { return len(c.errs) > n })
	if c.errs[n] != want.Error() {
		c.t.Errorf("Fehler %q, erwartet %q", c.errs[n], want)
	}
}

func (c *tester) noSecrets() {
	if d := c.view.Durak; d != nil {
		for i, x := range d.Draw {
			if (i == 0) != (x.R != 0) {
				c.t.Error("Nachziehstapel falsch verdeckt")
			}
		}
		for i, p := range d.Players {
			for _, x := range p.Hand {
				if (i == c.view.Me) != (x.R != 0) {
					c.t.Error("Hand falsch verdeckt")
				}
			}
		}
	}
	if d := c.view.Arschloch; d != nil {
		for i, p := range d.Players {
			for _, x := range p.Hand {
				if (i == c.view.Me) != (x.R != 0) {
					c.t.Error("Hand falsch verdeckt")
				}
			}
		}
		for _, s := range d.Swaps {
			for _, x := range append(slices.Clone(s.Got), s.Given...) {
				if (s.High == c.view.Me || s.Low == c.view.Me) != (x.R != 0) {
					c.t.Error("Tausch falsch verdeckt")
				}
			}
		}
	}
	g := c.view.Game
	if g == nil {
		return
	}
	for _, d := range g.Draw {
		if d.R != 0 {
			c.t.Error("Nachziehstapel verraten")
		}
	}
	for i, p := range g.Players {
		for _, d := range p.Hand {
			if (i == c.view.Me) != (d.R != 0) {
				c.t.Error("Hand falsch verdeckt")
			}
		}
		for _, d := range p.Hidden {
			if d != nil && d.R != 0 {
				c.t.Error("Verdeckte Karte verraten")
			}
		}
	}
}

// play spielt bis zum Ende (oder bis stop) mit und benutzt dafür nur die eigene Sicht.
func (c *tester) play(stop func() bool) {
	rng := rand.New(rand.NewPCG(1, 1))
	last := -1
	for c.next() {
		if c.view == nil || stop != nil && stop() {
			if c.view != nil {
				return
			}
			continue
		}
		v := c.view
		if v.Status == "end" {
			return
		}
		if v.Status == "vote" && v.Votes[v.Me] == nil {
			c.act(game.Action{Type: "vote", Decks: 2})
		}
		g := v.Game
		if g == nil || v.Reveal != nil {
			continue
		}
		if c.event == "deal" {
			if a, ok := game.BotStart(g, v.Me, v.StartRanks); ok {
				c.act(a)
			}
		}
		if g.Phase == game.Play && g.Cur == v.Me && g.Turns != last {
			last = g.Turns
			c.act(game.BotTurn(g, v.Me, rng))
		}
	}
	c.t.Error("Verbindung weg während der Partie")
}

func (c *tester) act(a game.Action) {
	b, _ := json.Marshal(map[string]any{"type": "action", "action": a})
	c.send(string(b))
}

func (c *tester) seats(n int) func() bool {
	return func() bool { return c.room != nil && len(c.room.Seats) == n }
}

func TestHostJoinBotsAndFullGame(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":5}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":" jaris "}`)
	b.until("beigetreten", b.seats(2))
	b.send(`{"type":"addBot"}`)
	b.wantErr(errHost)
	for range 4 {
		a.send(`{"type":"addBot"}`)
	}
	a.wantErr(errFull)
	c := dial(t, url, "Tom")
	c.send(`{"type":"join","name":"Jaris"}`)
	c.wantErr(errFull)
	a.send(`{"type":"start"}`)

	done := make(chan bool)
	go func() { b.play(nil); done <- true }()
	a.play(nil)
	<-done
	for _, p := range []*tester{a, b} {
		if p.view.Status != "end" || len(p.view.Game.Ranking) != 5 {
			t.Fatalf("nicht zu Ende: %+v", p.view)
		}
	}
	b.send(`{"type":"start"}`)
	b.wantErr(errHost)
	a.view, b.view = nil, nil
	a.send(`{"type":"start"}`)
	b.until("neue Partie", func() bool { return b.view != nil && b.view.Status == "vote" })
}

func (c *tester) playDurak() {
	last := -1
	for c.next() {
		if c.view == nil || c.view.Durak == nil {
			continue
		}
		if c.view.Status == "end" {
			return
		}
		g, me := c.view.Durak, c.view.Me
		if slices.Contains(g.Actors(), me) && g.Turns != last {
			last = g.Turns
			c.act(durak.Bot(g, me))
		}
	}
	c.t.Error("Verbindung weg während der Partie")
}

func TestDurakModeAndFullGame(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":7,"mode":"durak"}`)
	a.next()
	a.until("abgelehnt", func() bool { return len(a.errs) == 1 })
	a.send(`{"type":"host","max":8}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	b.send(`{"type":"mode","mode":"durak"}`)
	b.wantErr(errHost)
	for range 5 {
		a.send(`{"type":"addBot"}`)
	}
	a.until("sieben", a.seats(7))
	a.send(`{"type":"mode","mode":"durak"}`)
	a.wantErr(errMany)
	for range 3 {
		a.send(`{"type":"remove","seat":2}`)
	}
	a.send(`{"type":"mode","mode":"poker"}`)
	a.wantErr(errNotNow)
	a.send(`{"type":"mode","mode":"durak"}`)
	a.until("Durak", func() bool { return a.room.Mode == modeDurak && a.room.Max == 6 && len(a.room.Seats) == 4 })
	a.send(`{"type":"start"}`)

	done := make(chan bool)
	go func() { b.playDurak(); done <- true }()
	a.playDurak()
	<-done
	for _, p := range []*tester{a, b} {
		if p.view.Mode != modeDurak || len(p.view.Durak.Ranking) != 4 {
			t.Fatalf("nicht zu Ende: %+v", p.view)
		}
	}
}

func TestDurakBotTakesOver(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":2,"mode":"durak"}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"start"}`)
	b.until("Karten", func() bool { return b.view != nil })
	b.ws.CloseNow()
	a.playDurak()
	if !a.view.Seats[1].Bot {
		t.Error("kein Bot übernommen")
	}
}

func (c *tester) playArschloch() {
	last := -1
	for c.next() {
		if c.view == nil || c.view.Arschloch == nil {
			continue
		}
		if c.view.Status == "end" {
			return
		}
		g, me := c.view.Arschloch, c.view.Me
		if c.event == "deal" {
			last = -1
		}
		if slices.Contains(g.Actors(), me) && g.Turns != last {
			last = g.Turns
			c.act(arschloch.Bot(g, me))
		}
	}
	c.t.Error("Verbindung weg während der Partie")
}

func TestArschlochRounds(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":2,"mode":"arschloch"}`)
	a.until("abgelehnt", func() bool { return len(a.errs) == 1 })
	a.send(`{"type":"host","max":2}`)
	a.until("Raum", a.seats(1))
	a.send(`{"type":"mode","mode":"arschloch"}`)
	a.until("Arschloch", func() bool { return a.room.Mode == modeArschloch && a.room.Max == 3 })
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"start"}`)
	a.wantErr(errFew3)
	a.send(`{"type":"addBot"}`)
	a.until("drei", a.seats(3))

	round := func() []int {
		a.view, b.view = nil, nil
		a.send(`{"type":"start"}`)
		done := make(chan bool)
		go func() { b.playArschloch(); done <- true }()
		a.playArschloch()
		<-done
		return a.view.Arschloch.Ranking
	}
	first := round()
	if len(first) != 3 || len(a.view.Arschloch.Prev) != 0 {
		t.Fatalf("erste Runde: %+v", a.view.Arschloch)
	}
	// Nochmal: Die Rangfolge gilt weiter, es wird getauscht
	round()
	if g := a.view.Arschloch; !slices.Equal(g.Prev, first) || len(g.Swaps) != 1 {
		t.Fatalf("zweite Runde ohne Tausch: %+v", g)
	}
	// Ein neuer Spieler am Tisch: wieder ohne Tausch
	a.send(`{"type":"lobby"}`)
	a.until("Lobby", func() bool { return a.room.Status == "lobby" })
	a.send(`{"type":"remove","seat":2}`)
	a.until("zwei", a.seats(2))
	a.send(`{"type":"addBot"}`)
	a.until("wieder drei", a.seats(3))
	round()
	if g := a.view.Arschloch; len(g.Prev) != 0 {
		t.Fatalf("Tausch trotz neuem Spieler: %+v", g)
	}
}

func TestNamesAreUnique(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":2}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(`{"type":"hello","name":"JARIS","token":"token-token-token-Mia"}`)
	b.wantErr(errTaken)
	b.send(`{"type":"hello","name":"<x>","token":"token-token-token-Mia"}`)
	b.wantErr(errHello)
	b.send(`{"type":"join","name":"Niemand"}`)
	b.wantErr(errNoRoom)
	a.send(`{"type":"start"}`)
	a.wantErr(errFew)
}

func TestBotTakesOverAndPlayerReturns(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":3}`)
	b := dial(t, url, "Mia")
	a.until("Raum", a.seats(1))
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"start"}`)
	b.until("Karten", func() bool { return b.view != nil && b.view.Game != nil })
	b.ws.CloseNow()
	a.until("Vertretung", func() bool { return a.view != nil && a.view.Seats[1].Bot })
	b2 := dial(t, url, "Mia")
	b2.until("Tisch zurück", func() bool { return b2.view != nil && b2.view.Me == 1 })
	a.until("Mensch zurück", func() bool { return !a.view.Seats[1].Bot })

	// Absichtlich gehen und über den Namen zurückkommen
	b2.send(`{"type":"leave"}`)
	b2.until("draußen", func() bool { return b2.room == nil })
	a.until("Vertretung", func() bool { return a.view.Seats[1].Bot })
	x := dial(t, url, "Tom")
	x.send(`{"type":"join","name":"Jaris"}`)
	x.wantErr(errRunning)
	b2.send(`{"type":"join","name":"Jaris"}`)
	a.until("wieder da", func() bool { return !a.view.Seats[1].Bot })
}

func TestHostLeavesAndRoomCloses(t *testing.T) {
	h, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":4}`)
	a.until("Raum", a.seats(1))
	a.send(`{"type":"addBot"}`)
	b := dial(t, url, "Mia")
	a.until("Bot", a.seats(2))
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(3))
	a.ws.CloseNow()
	b.until("neuer Host", func() bool { return len(b.room.Seats) == 2 && b.room.Host == b.room.Me })
	b.send(`{"type":"start"}`)
	b.until("Karten", func() bool { return b.view != nil && b.view.Game != nil })
	b.ws.CloseNow()
	for range 100 {
		time.Sleep(10 * time.Millisecond)
		h.mu.Lock()
		empty := len(h.rooms) == 0 && len(h.players) == 0 && len(h.names) == 0
		h.mu.Unlock()
		if empty {
			return
		}
	}
	t.Error("Raum oder Spieler bleiben übrig")
}

func TestKick(t *testing.T) {
	_, url := setup(t)
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":4}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"remove","seat":0}`)
	a.wantErr(errNotNow)
	a.send(`{"type":"remove","seat":1}`)
	b.until("draußen", func() bool { return b.room == nil && len(b.errs) == 1 })
	a.until("Platz frei", a.seats(1))
}

func TestRoomListAndWatching(t *testing.T) {
	h, url := setup(t)
	ws, _, err := websocket.Dial(t.Context(), url, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ws.CloseNow() })
	guest := &tester{t: t, ws: ws} // sieht die Liste auch ohne Namen
	guest.send(`{"type":"list","on":true}`)
	guest.until("leere Liste", func() bool { return guest.list != nil && len(guest.list) == 0 })

	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":3,"mode":"durak"}`)
	a.until("Raum", a.seats(1))
	guest.until("offene Lobby", func() bool {
		return slices.Equal(guest.list, []listedRoom{{Host: "Jaris", Mode: modeDurak, Status: "lobby", Seats: 1, Max: 3}})
	})
	b := dial(t, url, "Mia")
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"start"}`)
	guest.until("läuft", func() bool { return guest.list[0].Status == "game" })

	// Zuschauen: keine Hand zu sehen (prüft noSecrets), ziehen geht nicht
	w := dial(t, url, "Tom")
	w.send(`{"type":"watch","name":"Niemand"}`)
	w.wantErr(errNoRoom)
	w.send(`{"type":"watch","name":"Jaris"}`)
	w.until("Tisch", func() bool { return w.view != nil && w.view.Durak != nil })
	if w.view.Me != -1 || w.room.Me != -1 {
		t.Errorf("Zuschauer auf Platz %d, im Raum %d", w.view.Me, w.room.Me)
	}
	w.send(`{"type":"action","action":{"type":"take"}}`)
	w.wantErr(errNotNow)
	w.send(`{"type":"start"}`)
	w.wantErr(errNotNow)
	watched := func(c *tester, names ...string) func() bool {
		return func() bool { return c.room != nil && slices.Equal(c.room.Watchers, names) }
	}
	a.until("Zuschauer", watched(a, "Tom"))
	guest.until("Zahl der Zuschauer", func() bool { return guest.list[0].Watchers == 1 })

	// Kurz weg: derselbe Zuschauer ist wieder da
	w.ws.CloseNow()
	w = dial(t, url, "Tom")
	w.until("wieder am Tisch", func() bool { return w.view != nil && w.view.Me == -1 })

	// Wer noch einen Platz hat, schaut nicht zu, sondern spielt weiter
	b.send(`{"type":"leave"}`)
	b.until("draußen", func() bool { return b.room == nil })
	b.send(`{"type":"list","on":true}`)
	b.until("eigener Platz", func() bool { return len(b.list) == 1 && b.list[0].Mine })
	b.send(`{"type":"watch","name":"Jaris"}`)
	b.until("zurück", func() bool { return b.room != nil && b.room.Me == 1 })

	done := make(chan bool)
	go func() { b.playDurak(); done <- true }()
	go func() {
		w.until("Ende gesehen", func() bool { return w.view.Status == "end" })
		done <- true
	}()
	a.playDurak()
	<-done
	<-done

	// In der Lobby darf sich der Zuschauer dazusetzen
	a.send(`{"type":"lobby"}`)
	w.until("Lobby", func() bool { return w.room.Status == "lobby" })
	w.send(`{"type":"join","name":"Jaris"}`)
	w.until("spielt mit", func() bool { return w.room.Me == 2 && len(w.room.Watchers) == 0 })

	// Ein stiller Abgang räumt auf, auch nur mit Zuschauern bleibt kein Raum übrig
	x := dial(t, url, "Eva")
	x.send(`{"type":"watch","name":"Jaris"}`)
	a.until("Eva", watched(a, "Eva"))
	x.ws.CloseNow()
	a.until("Eva weg", watched(a))
	y := dial(t, url, "Ida")
	y.send(`{"type":"watch","name":"Jaris"}`)
	y.until("schaut zu", watched(y, "Ida"))
	for _, c := range []*tester{a, b, w} {
		c.send(`{"type":"leave"}`)
	}
	y.until("Raum zu", func() bool { return y.room == nil && len(y.errs) == 1 })
	guest.until("Liste leer", func() bool { return len(guest.list) == 0 })
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.rooms) != 0 || h.players["token-token-token-Eva"] != nil {
		t.Error("Raum oder Zuschauer bleiben übrig")
	}
}

func TestEmotes(t *testing.T) {
	h, url := setup(t)
	h.Scale = 1 // die Partie soll nicht vorher enden
	a, b, w, x := dial(t, url, "Jaris"), dial(t, url, "Mia"), dial(t, url, "Tom"), dial(t, url, "Eva")
	a.send(`{"type":"host","max":2,"mode":"durak"}`)
	a.until("Raum", a.seats(1))
	a.send(`{"type":"emote","emote":"prost"}`) // noch in der Lobby
	a.wantErr(errNotNow)
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(`{"type":"start"}`)
	a.until("Tisch", func() bool { return a.view != nil })
	w.send(`{"type":"watch","name":"Jaris"}`)
	w.until("Tisch", func() bool { return w.view != nil })
	x.send(`{"type":"emote","emote":"prost"}`) // an keinem Tisch
	x.wantErr(errNotNow)

	// Zuschauer und Spieler: Alle sehen es, auch man selbst
	want := func(list ...string) {
		t.Helper()
		for _, c := range []*tester{a, b, w} {
			c.until("Emote", func() bool { return len(c.emotes) >= len(list) })
			if !slices.Equal(c.emotes, list) {
				t.Errorf("Emotes %v, erwartet %v", c.emotes, list)
			}
		}
	}
	tom, mia := fmt.Sprint(-1, "Tom", "prost"), fmt.Sprint(1, "Mia", "wuetend")
	w.send(`{"type":"emote","emote":"prost"}`)
	want(tom)
	// Zu schnell hintereinander fällt weg, Unbekanntes ist ein Fehler
	w.send(`{"type":"emote","emote":"prost"}`)
	w.send(`{"type":"emote","emote":"quatsch"}`)
	w.wantErr(errNotNow)
	b.send(`{"type":"emote","emote":"wuetend"}`)
	want(tom, mia)
}
