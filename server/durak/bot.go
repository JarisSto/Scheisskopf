package durak

import (
	"cmp"
	"slices"

	"scheisskopf/game"
)

// stale: Nach so vielen Zügen drehen sich die Karten vermutlich im Kreis.
const stale = 200

// Bot spielt einen Zug aus der maskierten Sicht seines Platzes. Er entscheidet ohne Zufall
// und genau wie src/shared/durak/bot.ts, das prüfen die Tests.
func Bot(g *State, seat int) game.Action {
	trump := func(c Card) bool { return c.S == g.Trump.S }
	cost := func(c Card) int {
		if trump(c) {
			return c.R + 20
		}
		return c.R
	}
	hand := slices.Clone(g.Players[seat].Hand)
	slices.SortFunc(hand, func(a, b Card) int { return cmp.Or(cost(a)-cost(b), a.ID-b.ID) })
	late, room := len(g.Draw) == 0, g.Limit-len(g.Pairs)
	attack := func(cards []Card) game.Action {
		a := game.Action{Type: "attack"}
		for _, c := range cards {
			a.Cards = append(a.Cards, c.ID)
		}
		return a
	}

	if len(g.Pairs) == 0 {
		// Niedrigste Karte und alles vom selben Wert. Trümpfe und hohe Paare erst am Ende dazulegen.
		// Zieht sich die Partie, die Karten durchwechseln, sonst wandern sie endlos im Kreis.
		low := hand[0]
		if g.Turns > stale {
			low = hand[g.Turns%len(hand)]
		}
		cards := []Card{low}
		for _, c := range hand {
			if c != low && c.R == low.R && (late || !trump(c) && c.R <= 11) {
				cards = append(cards, c)
			}
		}
		return attack(cards[:min(room, len(cards))])
	}

	if g.canPass(seat) {
		var fits, spare []Card
		for _, c := range hand {
			if g.onTable(c.R) && len(fits) < room {
				fits = append(fits, c)
			}
		}
		// Mit den letzten Karten fertig werden geht immer vor
		if late && len(fits) == len(hand) {
			return attack(fits)
		}
		// Wer aufnimmt, bekommt nur Ballast. Sonst darf es am Ende auch eine hohe Karte sein.
		most := 10
		if late && !g.Taking {
			most = 14
		}
		for _, c := range fits {
			if !trump(c) && c.R <= most {
				spare = append(spare, c)
			}
		}
		if len(spare) == 0 {
			return game.Action{Type: "pass"}
		}
		return attack(spare)
	}

	// Weiterleiten kostet nur eine Karte. Trumpf dafür nur, wenn es am Ende eng wird oder sonst nichts geht.
	var same, plain []int
	for _, c := range hand {
		if c.R == g.Pairs[0].A.R {
			same = append(same, c.ID)
			if !trump(c) {
				plain = append(plain, c.ID)
			}
		}
	}
	pass := func(ids []int) (game.Action, bool) {
		for n := len(ids); n > 0; n-- {
			if g.transferCards(seat, ids[:n]) != nil {
				return game.Action{Type: "transfer", Cards: ids[:n]}, true
			}
		}
		return game.Action{}, false
	}
	cheap := plain
	if late {
		cheap = same
	}
	if a, ok := pass(cheap); ok && g.Turns <= stale {
		return a
	}

	// Schwerste Angriffe zuerst, jeweils mit der billigsten passenden Karte
	var open []int
	for i, p := range g.Pairs {
		if p.D == nil {
			open = append(open, i)
		}
	}
	slices.SortFunc(open, func(x, y int) int { return cmp.Or(cost(g.Pairs[y].A)-cost(g.Pairs[x].A), x-y) })
	first, pricey := game.Action{}, false
	for _, slot := range open {
		a := g.Pairs[slot].A
		i := slices.IndexFunc(hand, func(c Card) bool { return g.beats(c, a) })
		if i < 0 {
			if a, ok := pass(same[:min(1, len(same))]); ok {
				return a
			}
			return game.Action{Type: "take"}
		}
		if first.Type == "" {
			first = game.Action{Type: "defend", Card: hand[i].ID, Slot: slot}
		}
		pricey = pricey || trump(hand[i]) && hand[i].R >= 12 && !trump(a)
		hand = slices.Delete(hand, i, i+1)
	}
	// Früh im Spiel keine hohen Trümpfe für wenige Karten opfern
	if pricey && len(g.Draw) > 8 && len(g.Pairs) <= 2 {
		return game.Action{Type: "take"}
	}
	return first
}
