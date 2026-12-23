package arschloch

import (
	"encoding/json"
	"math/rand/v2"
	"os"
	"reflect"
	"testing"

	"scheisskopf/game"
)

func plain(t *testing.T, v any) any {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	var out any
	json.Unmarshal(b, &out)
	return out
}

// Dieselben Partien müssen in Go genauso laufen wie in src/shared/arschloch, auch die Züge der Bots (bun run traces).
func TestSameRulesAsClient(t *testing.T) {
	data, err := os.ReadFile("testdata/traces.json")
	if err != nil {
		t.Fatal(err)
	}
	var games []struct {
		Start *State
		Steps []struct {
			Seat   int // -1 = Stich abräumen
			Action json.RawMessage
			Event  any
		}
		End any
	}
	if err := json.Unmarshal(data, &games); err != nil {
		t.Fatal(err)
	}
	if len(games) == 0 {
		t.Fatal("keine Partien")
	}
	for i, tr := range games {
		g := tr.Start
		for k, s := range tr.Steps {
			var ev game.Event
			if s.Seat < 0 {
				if !g.TrickOver() {
					t.Fatalf("Partie %d, Zug %d: Stich ist noch nicht vorbei", i, k)
				}
				ev = g.FinishTrick()
			} else {
				a, zero := game.NewAction(), game.Action{}
				json.Unmarshal(s.Action, &a)
				json.Unmarshal(s.Action, &zero)
				if bot := Bot(g.Masked(s.Seat), s.Seat); !reflect.DeepEqual(bot, zero) {
					t.Fatalf("Partie %d, Zug %d: Bot spielt %+v statt %+v", i, k, bot, zero)
				}
				if ev, err = g.Apply(s.Seat, a); err != nil {
					t.Fatalf("Partie %d, Zug %d: %v", i, k, err)
				}
			}
			if got := plain(t, ev); !reflect.DeepEqual(got, s.Event) {
				t.Fatalf("Partie %d, Zug %d: %v, erwartet %v", i, k, got, s.Event)
			}
		}
		if !reflect.DeepEqual(plain(t, g), tr.End) {
			t.Fatalf("Partie %d endet anders", i)
		}
	}
}

func TestBotGamesFinish(t *testing.T) {
	for n := MinPlayers; n <= MaxPlayers; n++ {
		var prev []int
		for i := range 200 {
			g := New(n, prev, rand.New(rand.NewPCG(uint64(n), uint64(i))))
			for g.Phase != game.Over {
				if g.Turns > 1000 {
					t.Fatalf("Endlos: %d Spieler, Partie %d", n, i)
				}
				if g.TrickOver() {
					g.FinishTrick()
				} else if s := g.Actors()[0]; true {
					if _, err := g.Apply(s, Bot(g.Masked(s), s)); err != nil {
						t.Fatal(err)
					}
				}
				seen := map[int]bool{}
				for _, c := range append(append([]Card{}, g.Trick...), g.Out...) {
					seen[c.ID] = true
				}
				for _, p := range g.Players {
					for _, c := range p.Hand {
						seen[c.ID] = true
					}
				}
				if len(seen) != 52 {
					t.Fatal("Karten verloren")
				}
			}
			if len(g.Ranking) != n {
				t.Fatal("Rangliste unvollständig")
			}
			prev = g.Ranking
		}
	}
}

func TestBadInputChangesNothing(t *testing.T) {
	for _, prev := range [][]int{nil, {2, 0, 1}} {
		g := New(3, prev, rand.New(rand.NewPCG(1, 2)))
		before := plain(t, g)
		for _, in := range []string{
			`{}`, `{"type":"play"}`, `{"type":"play","cards":[]}`, `{"type":"play","cards":[999]}`, `{"type":"play","cards":[-1]}`,
			`{"type":"pass"}`, `{"type":"give"}`, `{"type":"give","cards":[]}`, `{"type":"give","cards":[999,998]}`, `{"type":"take"}`,
			`{"type":"ask"}`, `{"type":"ask","r":1}`, `{"type":"ask","r":15}`,
		} {
			for seat := range 3 {
				a := game.NewAction()
				json.Unmarshal([]byte(in), &a)
				if _, err := g.Apply(seat, a); err == nil {
					t.Errorf("%s wurde angenommen", in)
				}
			}
		}
		for seat, p := range g.Players {
			id := p.Hand[0].ID
			for _, kind := range []string{"play", "give"} {
				if _, err := g.Apply(seat, game.Action{Type: kind, Cards: []int{id, id}}); err == nil {
					t.Error("doppelte Karte wurde angenommen")
				}
			}
		}
		if !reflect.DeepEqual(plain(t, g), before) {
			t.Error("Spielstand hat sich geändert")
		}
	}
}
