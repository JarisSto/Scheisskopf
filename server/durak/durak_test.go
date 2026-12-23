package durak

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

// Dieselben Partien müssen in Go genauso laufen wie in src/shared/durak, auch die Züge der Bots (bun run traces).
func TestSameRulesAsClient(t *testing.T) {
	data, err := os.ReadFile("testdata/traces.json")
	if err != nil {
		t.Fatal(err)
	}
	var games []struct {
		Start *State
		Steps []struct {
			Seat   int // -1 = Angriff abrechnen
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
				if !g.BoutOver() {
					t.Fatalf("Partie %d, Zug %d: Angriff ist noch nicht vorbei", i, k)
				}
				ev = g.FinishBout()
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
	for n := game.MinPlayers; n <= MaxPlayers; n++ {
		for i := range 200 {
			g := New(n, rand.New(rand.NewPCG(uint64(n), uint64(i))))
			for g.Phase == game.Play {
				if g.Turns > 2000 {
					t.Fatalf("Endlos: %d Spieler, Partie %d", n, i)
				}
				if g.BoutOver() {
					g.FinishBout()
				} else if s := g.Actors()[0]; true {
					if _, err := g.Apply(s, Bot(g.Masked(s), s)); err != nil {
						t.Fatal(err)
					}
				}
				seen := map[int]bool{}
				add := func(cs ...Card) {
					for _, c := range cs {
						seen[c.ID] = true
					}
				}
				add(g.Draw...)
				add(g.Out...)
				for _, p := range g.Players {
					add(p.Hand...)
				}
				for _, p := range g.Pairs {
					add(p.A)
					if p.D != nil {
						add(*p.D)
					}
				}
				if len(seen) != 36 {
					t.Fatal("Karten verloren")
				}
			}
			if len(g.Ranking) != n {
				t.Fatal("Rangliste unvollständig")
			}
		}
	}
}

func TestBadInputChangesNothing(t *testing.T) {
	g := New(3, rand.New(rand.NewPCG(1, 2)))
	before := plain(t, g)
	id := g.Players[g.Attacker].Hand[0].ID
	for _, in := range []string{
		`{}`, `{"type":"attack"}`, `{"type":"attack","cards":[]}`, `{"type":"attack","cards":[999]}`, `{"type":"attack","cards":[-1]}`,
		`{"type":"defend"}`, `{"type":"defend","slot":0,"card":0}`, `{"type":"transfer"}`, `{"type":"transfer","cards":[0]}`, `{"type":"take"}`, `{"type":"pass"}`, `{"type":"play","cards":[0]}`,
	} {
		for seat := range 3 {
			a := game.NewAction()
			json.Unmarshal([]byte(in), &a)
			if _, err := g.Apply(seat, a); err == nil {
				t.Errorf("%s wurde angenommen", in)
			}
		}
	}
	if _, err := g.Apply(g.Attacker, game.Action{Type: "attack", Cards: []int{id, id}}); err == nil {
		t.Error("doppelte Karte wurde angenommen")
	}
	if !reflect.DeepEqual(plain(t, g), before) {
		t.Error("Spielstand hat sich geändert")
	}
}
