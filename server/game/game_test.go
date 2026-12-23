package game

import (
	"encoding/json"
	"math/rand/v2"
	"os"
	"reflect"
	"testing"
)

func same(t *testing.T, got, want any) bool {
	t.Helper()
	b, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	var a any
	json.Unmarshal(b, &a)
	return reflect.DeepEqual(a, want)
}

// Dieselben Partien müssen in Go genauso laufen wie in src/shared (bun run traces).
func TestSameRulesAsClient(t *testing.T) {
	data, err := os.ReadFile("testdata/traces.json")
	if err != nil {
		t.Fatal(err)
	}
	var games []struct {
		Start *State
		Steps []struct {
			Seat   int
			Action json.RawMessage
			Event  any
			Cur    int
		}
		End any
	}
	if err := json.Unmarshal(data, &games); err != nil {
		t.Fatal(err)
	}
	for i, tr := range games {
		g := tr.Start
		for k, s := range tr.Steps {
			a := NewAction()
			json.Unmarshal(s.Action, &a)
			ev, err := g.Apply(s.Seat, a)
			if err != nil || !same(t, ev, s.Event) || g.Cur != s.Cur {
				t.Fatalf("Partie %d, Zug %d: %v %v, erwartet %v (dran %d statt %d)", i, k, ev, err, s.Event, g.Cur, s.Cur)
			}
		}
		if !same(t, g, tr.End) {
			t.Fatalf("Partie %d endet anders", i)
		}
	}
}

func allCards(g *State) map[int]bool {
	seen := map[int]bool{}
	add := func(cs []Card) {
		for _, c := range cs {
			seen[c.ID] = true
		}
	}
	add(g.Draw)
	add(g.Pile)
	add(g.Out)
	for _, p := range g.Players {
		add(p.Hand)
		add(slots(p.Open))
		add(slots(p.Hidden))
	}
	return seen
}

// Selten kreisen dieselben Karten ewig, meist weil jeder Zug erzwungen ist. Das geben die Regeln her
// (zu zweit bis viert etwa 1 von 2.800 Partien). Erst auffällig viele solche Partien sind ein Fehler.
func TestBotGamesFinish(t *testing.T) {
	const maxEndless = 5 // von 1.400
	endless := 0
	for n := MinPlayers; n <= MaxPlayers; n++ {
		for i := range 200 {
			rng := rand.New(rand.NewPCG(uint64(n), uint64(i)))
			decks := DecksFor(n)
			if decks == 0 {
				decks = 1 + i%2
			}
			g := New(n, decks, rng)
			do := func(seat int, a Action) {
				if _, err := g.Apply(seat, a); err != nil {
					t.Fatalf("%d Spieler, Partie %d: %v bei %+v", n, i, err, a)
				}
			}
			started := false
			for s := range n {
				if a, ok := BotSwap(g.Masked(s), s); ok {
					do(s, a)
				}
			}
			for s := 0; s < n && !started; s++ {
				if a, ok := BotStart(g.Masked(s), s, g.StartRanks()); ok {
					do(s, a)
					started = true
				}
			}
			for g.Phase == Play && g.Turns <= 3000 {
				late := false
				if g.Late != nil && rng.Float64() < 0.7 {
					seat := g.Late.Seat
					var a Action
					if a, late = BotLate(g.Masked(seat), seat); late {
						do(seat, a)
					}
				}
				if !late {
					do(g.Cur, BotTurn(g.Masked(g.Cur), g.Cur, rng))
				}
				if len(allCards(g)) != 55*decks {
					t.Fatal("Karten verloren")
				}
			}
			if g.Phase == Play {
				endless++
				t.Logf("Endlos: %d Spieler, Partie %d", n, i)
			} else if len(g.Ranking) != n {
				t.Fatal("Rangliste unvollständig")
			}
		}
	}
	if endless > maxEndless {
		t.Errorf("%d Partien enden nicht, höchstens %d erwartet", endless, maxEndless)
	}
}

func TestBadInputChangesNothing(t *testing.T) {
	g := New(3, 1, rand.New(rand.NewPCG(1, 2)))
	before, _ := json.Marshal(g)
	id := g.Players[0].Hand[0].ID
	for _, in := range []string{
		`{"type":"play"}`, `{"type":"play","cards":[]}`, `{"type":"play","cards":[999]}`, `{"type":"play","cards":[-1,-1]}`,
		`{"type":"flip"}`, `{"type":"flip","slot":7}`, `{"type":"swap"}`, `{"type":"swap","slot":-1,"card":0}`, `{"type":"take"}`, `{"type":"quatsch"}`, `{}`,
	} {
		a := NewAction()
		json.Unmarshal([]byte(in), &a)
		if _, err := g.Apply(0, a); err == nil {
			t.Errorf("%s wurde angenommen", in)
		}
	}
	if _, err := g.Apply(0, Action{Type: "play", Cards: []int{id, id}}); err == nil {
		t.Error("doppelte Karte wurde angenommen")
	}
	if after, _ := json.Marshal(g); string(after) != string(before) {
		t.Error("Spielstand hat sich geändert")
	}
}
