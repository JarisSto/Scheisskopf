package game

import (
	"math"
	"slices"
)

// Bots bekommen nur die maskierte Sicht ihres Platzes und können deshalb nicht schummeln.

func worth(r int) int {
	switch r {
	case Joker:
		return 20
	case 10:
		return 19
	case 2:
		return 18
	case 3:
		return 17
	}
	return r
}

func ids(cards []Card) []int {
	out := make([]int, len(cards))
	for i, c := range cards {
		out[i] = c.ID
	}
	return out
}

// BotSwap: beste Handkarte gegen die schwächste offene tauschen, wenn es sich lohnt.
func BotSwap(g *State, seat int) (Action, bool) {
	p := g.Players[seat]
	if !g.canSwap(seat) || len(p.Hand) == 0 || countSlots(p.Open) < 3 {
		return Action{}, false
	}
	best, slot := p.Hand[0], 0
	for _, c := range p.Hand {
		if worth(c.R) > worth(best.R) {
			best = c
		}
	}
	for i, c := range p.Open {
		if worth(c.R) < worth(p.Open[slot].R) {
			slot = i
		}
	}
	return Action{Type: "swap", Card: best.ID, Slot: slot}, worth(best.R) > worth(p.Open[slot].R)
}

// BotStart: niedrigste erlaubte Startkarten legen.
func BotStart(g *State, seat int, starts []int) (Action, bool) {
	var lay []Card
	for _, c := range g.Players[seat].Hand {
		if !slices.Contains(starts, c.R) {
			continue
		}
		if len(lay) > 0 && c.R < lay[0].R {
			lay = nil
		}
		if len(lay) == 0 || c.R == lay[0].R {
			lay = append(lay, c)
		}
	}
	if len(lay) == 0 {
		return Action{}, false
	}
	return Action{Type: "play", Cards: ids(lay[:min(len(lay), bombSize)])}, true
}

// BotLate: zwischenwerfen. Sonderkarten hebt der Bot auf, außer sie machen eine Bombe voll.
func BotLate(g *State, seat int) (Action, bool) {
	if g.Late == nil || g.Late.Seat != seat {
		return Action{}, false
	}
	r := g.Pile[len(g.Pile)-1].R
	run := topRun(g.Pile, r)
	cards := g.Late.Cards[:min(len(g.Late.Cards), bombSize-run)]
	return Action{Type: "play", Cards: cards}, !special(r) || run+len(cards) == bombSize
}

func BotTurn(g *State, seat int, rng Rng) Action {
	p := g.Players[seat]
	if g.mustTake(seat) {
		return Action{Type: "take"}
	}
	from := g.source(seat)
	if from == srcHidden {
		var free []int
		for i, c := range p.Hidden {
			if c != nil {
				free = append(free, i)
			}
		}
		return Action{Type: "flip", Slot: free[rng.IntN(len(free))]}
	}

	groups := map[int][]Card{}
	for _, c := range g.visible(seat) {
		if canPlay(g.Pile, c.R) {
			groups[c.R] = append(groups[c.R], c)
		}
	}
	// Offene Karten hinten anhängen: Bei einer Kombination müssen alle Handkarten dabei sein
	combine := from == srcHand && g.canCombine(seat)
	if combine {
		for _, c := range slots(p.Open) {
			if groups[c.R] != nil {
				groups[c.R] = append(groups[c.R], c)
			}
		}
	}

	next := g.Players[g.others(seat)[0]]
	danger := len(next.Hand)+countSlots(next.Open) <= 3
	noise := 4.0
	if g.Turns > 300 { // in Endlosschleifen zufälliger spielen
		noise = 60
	}

	var best []Card
	bestScore, pile := math.Inf(-1), float64(len(g.Pile))
	for r, all := range groups {
		most := min(len(all), bombSize-topRun(g.Pile, r))
		if most <= 0 {
			continue
		}
		bomb := topRun(g.Pile, r)+most == bombSize
		n := most
		if !bomb && !combine && (special(r) || (r >= 13 && len(g.Draw) > 0)) {
			n = 1
		}
		score := float64(40 - r + n*2)
		switch r {
		case 3:
			score = 12
		case 2:
			score = 10
		case 10:
			score = 6 + pile*0.4
		case Joker:
			score = 2 + pile*1.5
			if danger {
				score += 25
			}
		case 8:
			if danger {
				score += 12
			}
		case 7:
			if danger {
				score += 5
			}
		}
		if bomb {
			score += 30
		}
		score += rng.Float64() * noise
		if score > bestScore {
			bestScore, best = score, all[:n]
		}
	}
	return Action{Type: "play", Cards: ids(best)}
}
