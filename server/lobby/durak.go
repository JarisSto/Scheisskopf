package lobby

import (
	"scheisskopf/durak"
	"scheisskopf/game"
)

// Ablauf eines Durak-Tisches. Gegenstück zu src/shared/durak/session.ts.

func (t *table) dealDurak() {
	t.durak = durak.New(len(t.seats), t.rng)
	t.status = "game"
	t.emit(game.Event{"type": "deal"})
	t.nextDurak(2600)
}

func (t *table) actDurak(seat int, a game.Action) error {
	if t.status != "game" {
		return errNotNow
	}
	ev, err := t.durak.Apply(seat, a)
	if err != nil {
		return err
	}
	t.emit(ev)
	t.nextDurak(0)
	return nil
}

// nextDurak plant, was von allein passiert: Angriff abrechnen, Bot-Zug oder Endstand.
func (t *table) nextDurak(extra float64) {
	g := t.durak
	turn := g.Turns
	if g.Phase == game.Over {
		if t.status == "game" {
			t.after(ms(1600), func() {
				if t.status == "game" {
					t.status = "end"
					t.emit(game.Event{"type": "end"})
				}
			})
		}
		return
	}
	if g.BoutOver() {
		// Kurz liegen lassen, damit man die letzte Karte noch sieht
		t.after(ms(1200*max(0.6, t.pace())), func() {
			if g.Turns == turn {
				t.emit(g.FinishBout())
				t.nextDurak(500)
			}
		})
		return
	}
	for _, s := range g.Actors() {
		if t.seats[s].Bot {
			t.after(ms((extra+900+t.rng.Float64()*550)*t.pace()), func() {
				if g.Turns == turn && t.seats[s].Bot {
					t.act(s, durak.Bot(g.Masked(s), s))
				}
			})
			return
		}
	}
}
