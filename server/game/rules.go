package game

import "slices"

var startTiers = [][]int{{4, 5, 6, 7}, {8}, {9}, {11}, {12}, {13}, {14}}

func special(r int) bool { return r == 2 || r == 3 || r == 10 || r == Joker }

// DecksFor: Anzahl Decks, 0 = die Spieler stimmen ab.
func DecksFor(players int) int {
	switch {
	case players < 5:
		return 1
	case players == 5:
		return 0
	}
	return 2
}

// StartRanks: Werte, mit denen gerade begonnen werden darf.
func (g *State) StartRanks() []int {
	for _, tier := range startTiers {
		for _, p := range g.Players {
			for _, c := range p.Hand {
				if slices.Contains(tier, c.R) {
					return tier
				}
			}
		}
	}
	return []int{}
}

// Effective: oberste Karte, die keine 3 ist. 0 = nichts zu schlagen.
func Effective(pile []Card) int {
	for i := len(pile) - 1; i >= 0; i-- {
		if pile[i].R != 3 {
			return pile[i].R
		}
	}
	return 0
}

func canPlay(pile []Card, r int) bool {
	e := Effective(pile)
	switch {
	case e == Joker:
		return r == 3
	case special(r) || e == 0 || e == 2:
		return true
	case e == 7:
		return r <= 7
	}
	return r >= e
}

func topRun(pile []Card, r int) int {
	n := 0
	for n < len(pile) && pile[len(pile)-1-n].R == r {
		n++
	}
	return n
}

// ClearsPile: Räumt dieser Zug den Stapel ab (10 oder Bombe)?
func (g *State) ClearsPile(cards []Card) bool {
	r := cards[0].R
	return canPlay(g.Pile, r) && (r == 10 || topRun(g.Pile, r)+len(cards) == bombSize)
}

type src int

const (
	srcHand src = iota
	srcOpen
	srcHidden
)

func countSlots(s []*Card) int {
	n := 0
	for _, c := range s {
		if c != nil {
			n++
		}
	}
	return n
}

func (g *State) source(seat int) src {
	p := g.Players[seat]
	switch {
	case len(p.Hand) > 0:
		return srcHand
	case countSlots(p.Open) > 0:
		return srcOpen
	}
	return srcHidden
}

// visible: Karten, aus denen der Platz gerade legen muss (leer bei verdeckten).
func (g *State) visible(seat int) []Card {
	p := g.Players[seat]
	if len(p.Hand) > 0 {
		return p.Hand
	}
	return slots(p.Open)
}

func slots(s []*Card) []Card {
	var out []Card
	for _, c := range s {
		if c != nil {
			out = append(out, *c)
		}
	}
	return out
}

// canCombine: Letzte Handkarten (ein Wert) dürfen mit gleichen offenen Karten zusammen gelegt werden.
func (g *State) canCombine(seat int) bool {
	hand := g.Players[seat].Hand
	return len(g.Draw) == 0 && len(hand) > 0 && !slices.ContainsFunc(hand, func(c Card) bool { return c.R != hand[0].R })
}

func (g *State) mustTake(seat int) bool {
	if g.source(seat) == srcHidden {
		return Effective(g.Pile) == Joker
	}
	return !slices.ContainsFunc(g.visible(seat), func(c Card) bool { return canPlay(g.Pile, c.R) })
}

func (g *State) canSwap(seat int) bool {
	p := g.Players[seat]
	return g.Phase != Over && !p.Swapped && !p.Played
}

// ownCards: die Karten zu den IDs und wie viele davon von der Hand kommen. nil, wenn eine ID nicht dazugehört.
func (g *State) ownCards(seat int, ids []int) (cards []Card, fromHand int) {
	p := g.Players[seat]
	open := slots(p.Open)
	for _, id := range ids {
		is := func(c Card) bool { return c.ID == id }
		if i := slices.IndexFunc(p.Hand, is); i >= 0 {
			cards = append(cards, p.Hand[i])
			fromHand++
		} else if i := slices.IndexFunc(open, is); i >= 0 {
			cards = append(cards, open[i])
		} else {
			return nil, 0
		}
	}
	return cards, fromHand
}

func (g *State) canLay(seat int, ids, starts []int) bool {
	if len(ids) == 0 || len(ids) > bombSize {
		return false
	}
	for i, id := range ids {
		if slices.Contains(ids[:i], id) {
			return false
		}
	}
	cards, fromHand := g.ownCards(seat, ids)
	if cards == nil {
		return false
	}
	r := cards[0].R
	if slices.ContainsFunc(cards, func(c Card) bool { return c.R != r }) || len(cards) > bombSize-topRun(g.Pile, r) {
		return false
	}
	if g.Phase == Start {
		return fromHand == len(cards) && slices.Contains(starts, r)
	}
	// Zwischenwerfen ergänzt den eigenen Zug, deshalb geht auch ein Joker auf den eigenen Joker
	if g.Phase == Play && seat != g.Cur {
		return g.Late != nil && g.Late.Seat == seat && !slices.ContainsFunc(ids, func(id int) bool { return !slices.Contains(g.Late.Cards, id) })
	}
	if g.Phase != Play || !canPlay(g.Pile, r) {
		return false
	}
	if hand := len(g.Players[seat].Hand); hand > 0 && fromHand < len(cards) {
		return g.canCombine(seat) && fromHand == hand
	}
	return true
}

// others: noch aktive Mitspieler in Zugreihenfolge nach seat.
func (g *State) others(seat int) []int {
	n, out := len(g.Players), []int{}
	for k := 1; k < n; k++ {
		if q := (seat + k) % n; !g.Players[q].Done {
			out = append(out, q)
		}
	}
	return out
}
