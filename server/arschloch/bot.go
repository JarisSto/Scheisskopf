package arschloch

import (
	"cmp"
	"slices"

	"scheisskopf/game"
)

// Bot spielt einen Zug aus der maskierten Sicht seines Platzes. Er entscheidet ohne Zufall
// und genau wie src/shared/arschloch/bot.ts, das prüfen die Tests.
func Bot(g *State, seat int) game.Action {
	hand := slices.Clone(g.Players[seat].Hand)
	slices.SortFunc(hand, func(a, b Card) int { return cmp.Or(strength(a.R)-strength(b.R), a.ID-b.ID) })
	action := func(kind string, cards []Card) game.Action {
		a := game.Action{Type: kind}
		for _, c := range cards {
			a.Cards = append(a.Cards, c.ID)
		}
		return a
	}

	if s := g.openSwap(seat); s != nil && s.Ask == 0 {
		// Hohe Werte sind am besten, aber je mehr davon man selbst hat, desto eher geht die Frage ins Leere
		worth := func(r int) int {
			n := 4
			for _, c := range hand {
				if c.R == r {
					n--
				}
			}
			return strength(r) * n
		}
		r := 2
		for x := 14; x > 2; x-- {
			if worth(x) > worth(r) {
				r = x
			}
		}
		return game.Action{Type: "ask", R: r}
	} else if s != nil {
		// Niedrige einzelne Karten zuerst abgeben, Paare und Drillinge möglichst behalten
		same := map[int]int{}
		for _, c := range hand {
			same[c.R]++
		}
		cost := func(c Card) int { return strength(c.R) + 3*(same[c.R]-1) }
		slices.SortFunc(hand, func(a, b Card) int { return cmp.Or(cost(a)-cost(b), a.ID-b.ID) })
		return action("give", hand[:len(s.Got)])
	}

	// Gleiche Karten zusammen, die niedrigsten vorn
	var groups [][]Card
	for _, c := range hand {
		if n := len(groups); n > 0 && groups[n-1][0].R == c.R {
			groups[n-1] = append(groups[n-1], c)
		} else {
			groups = append(groups, []Card{c})
		}
	}

	top := g.Top
	if top == nil {
		// Mit zwei Werten auf der Hand holt die 2 sicher den Stich, der Rest geht danach weg
		lead := groups[0]
		if len(groups) == 2 && strength(groups[1][0].R) == highest {
			lead = groups[1]
		}
		return action("play", lead)
	}

	// Ein Paar aufzureißen ist so teuer wie eine höhere Karte
	cost := func(x []Card) int { return strength(x[0].R) + 3*(len(x)-top.Count) }
	var best []Card
	for _, x := range groups {
		if len(x) >= top.Count && strength(x[0].R) > strength(top.R) && (best == nil || cost(x) < cost(best)) {
			best = x
		}
	}
	if best == nil {
		return game.Action{Type: "pass"}
	}
	// Asse und Zweien aufheben, solange man selbst und alle anderen noch viele Karten haben
	rush := false
	for s, p := range g.Players {
		rush = rush || s != seat && !p.Done && len(p.Hand) <= 3
	}
	if cost(best) >= 14 && len(hand)-top.Count > 5 && !rush {
		return game.Action{Type: "pass"}
	}
	return action("play", best[:top.Count])
}
