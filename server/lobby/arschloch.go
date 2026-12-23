package lobby

import (
	"scheisskopf/arschloch"
	"scheisskopf/game"
)

// Ablauf eines Tisches mit Arschloch. Gegenstück zu src/shared/arschloch/session.ts.

func (t *table) dealArschloch() {
	t.arschloch = arschloch.New(len(t.seats), t.prev, t.rng)
	t.status = "game"
	t.emit(game.Event{"type": "deal"})
	t.nextArschloch(2600)
}

func (t *table) actArschloch(seat int, a game.Action) error {
	if t.status != "game" {
		return errNotNow
	}
	ev, err := t.arschloch.Apply(seat, a)
	if err != nil {
		return err
	}
	t.emit(ev)
	t.nextArschloch(0)
	return nil
}

// nextArschloch plant, was von allein passiert: Stich abräumen, Bot-Zug oder Endstand.
func (t *table) nextArschloch(extra float64) {
	g := t.arschloch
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
	if g.TrickOver() {
		// Kurz liegen lassen, damit man die letzten Karten noch sieht
		t.after(ms(1300*max(0.6, t.pace())), func() {
			if g.Turns == turn {
				t.emit(g.FinishTrick())
				t.nextArschloch(300)
			}
		})
		return
	}
	for _, s := range g.Actors() {
		if t.seats[s].Bot {
			t.after(ms((extra+900+t.rng.Float64()*550)*t.pace()), func() {
				if g.Turns == turn && t.seats[s].Bot {
					t.act(s, arschloch.Bot(g.Masked(s), s))
				}
			})
			return
		}
	}
}
