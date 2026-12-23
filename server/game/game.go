// Package game enthält die Spielregeln (siehe game.md): Spielstand, Prüfen und Anwenden von
// Aktionen, Bots. Kein Timing, kein Netzwerk. Gegenstück im Client: src/shared.
package game

import (
	"errors"
	"slices"
)

const (
	Joker      = 15
	MinPlayers = 2
	MaxPlayers = 8
	handSize   = 5
	bombSize   = 4
)

// Card: R = Wert (2-14, 15 = Joker). R = 0 heißt, der Betrachter kennt die Karte nicht.
type Card struct {
	ID int `json:"id"`
	R  int `json:"r"`
	S  int `json:"s"`
}

type Player struct {
	Hand    []Card  `json:"hand"`
	Open    []*Card `json:"open"`
	Hidden  []*Card `json:"hidden"`
	Swapped bool    `json:"swapped"`
	Played  bool    `json:"played"`
	Done    bool    `json:"done"`
}

const (
	Start = "start"
	Play  = "play"
	Over  = "over"
)

type State struct {
	Decks   int       `json:"decks"`
	Players []*Player `json:"players"`
	Draw    []Card    `json:"draw"`
	Pile    []Card    `json:"pile"`
	Out     []Card    `json:"out"`
	Cur     int       `json:"cur"`
	Phase   string    `json:"phase"`
	Ranking []int     `json:"ranking"`
	Loser   int       `json:"loser"`
	Turns   int       `json:"turns"`
	Late    *Late     `json:"late"`
}

// Late ist die Gelegenheit zum Zwischenwerfen: gerade gezogene Karten (IDs) vom selben Wert wie
// die eben gelegten. Nur Seat sieht das. Wird nie geändert, nur ersetzt.
type Late struct {
	Seat  int   `json:"seat"`
	Cards []int `json:"cards"`
}

// Action ist ein Spielzug vom Client. Fehlende Felder müssen ungültig sein, siehe NewAction.
type Action struct {
	Type  string `json:"type"`
	Cards []int  `json:"cards,omitempty"`
	Slot  int    `json:"slot"`
	Card  int    `json:"card"`
	Decks int    `json:"decks,omitempty"`
	R     int    `json:"r,omitempty"` // Arschloch: gefragter Wert
}

// NewAction liefert die Vorlage zum Einlesen: nicht gesetzte Felder bleiben ungültig.
func NewAction() Action { return Action{Slot: -1, Card: -1} }

// Event beschreibt für die Clients, was passiert ist (GameEvent in protocol.ts).
type Event map[string]any

// Rng ist die Zufallsquelle, erfüllt von *rand.Rand.
type Rng interface {
	Float64() float64
	IntN(n int) int
}

func createDeck(decks int, rng Rng) []Card {
	var d []Card
	for range decks {
		for s := range 4 {
			for r := 2; r <= 14; r++ {
				d = append(d, Card{R: r, S: s})
			}
		}
		for j := range 3 {
			d = append(d, Card{R: Joker, S: j})
		}
	}
	for i := len(d) - 1; i > 0; i-- {
		j := rng.IntN(i + 1)
		d[i], d[j] = d[j], d[i]
	}
	// IDs erst nach dem Mischen vergeben, damit sie nichts über die Karte verraten
	for i := range d {
		d[i].ID = i
	}
	return d
}

// New mischt und teilt aus. Hat niemand eine Startkarte, wird neu gegeben.
func New(players, decks int, rng Rng) *State {
	for {
		if g := deal(players, decks, rng); len(g.StartRanks()) > 0 {
			return g
		}
	}
}

func deal(n, decks int, rng Rng) *State {
	g := &State{Decks: decks, Draw: createDeck(decks, rng), Pile: []Card{}, Out: []Card{}, Ranking: []int{}, Cur: -1, Loser: -1, Phase: Start}
	for range n {
		g.Players = append(g.Players, &Player{Hand: []Card{}})
	}
	each := func(count int, give func(p *Player, c Card)) {
		for range count {
			for _, p := range g.Players {
				give(p, g.pop())
			}
		}
	}
	each(3, func(p *Player, c Card) { p.Hidden = append(p.Hidden, &c) })
	each(3, func(p *Player, c Card) { p.Open = append(p.Open, &c) })
	each(handSize, func(p *Player, c Card) { p.Hand = append(p.Hand, c) })
	return g
}

func (g *State) pop() Card {
	c := g.Draw[len(g.Draw)-1]
	g.Draw = g.Draw[:len(g.Draw)-1]
	return c
}

// Fehler, die der Spieler zu sehen bekommt. Der Spielstand bleibt dabei unverändert.
var (
	errPlay    = errors.New("Diese Karten darfst du nicht legen")
	errFlip    = errors.New("Aufdecken nicht erlaubt")
	errTake    = errors.New("Aufnehmen nicht erlaubt")
	errSwap    = errors.New("Tauschen nicht erlaubt")
	errUnknown = errors.New("Unbekannte Aktion")
)

// Check prüft eine Aktion, ohne etwas zu ändern, und liefert die gespielten Karten.
func (g *State) Check(seat int, a Action) ([]Card, error) {
	p := g.Players[seat]
	myTurn := g.Phase == Play && g.Cur == seat
	slotOK := a.Slot >= 0 && a.Slot < 3
	switch a.Type {
	case "play":
		if !g.canLay(seat, a.Cards, g.StartRanks()) {
			return nil, errPlay
		}
		cards, _ := g.ownCards(seat, a.Cards)
		return cards, nil
	case "flip":
		if !myTurn || !slotOK || p.Hidden[a.Slot] == nil || g.source(seat) != srcHidden || Effective(g.Pile) == Joker {
			return nil, errFlip
		}
		return []Card{*p.Hidden[a.Slot]}, nil
	case "take":
		if !myTurn || !g.mustTake(seat) {
			return nil, errTake
		}
		return nil, nil
	case "swap":
		if !g.canSwap(seat) || !slotOK || p.Open[a.Slot] == nil || !slices.ContainsFunc(p.Hand, func(c Card) bool { return c.ID == a.Card }) {
			return nil, errSwap
		}
		return nil, nil
	}
	return nil, errUnknown
}

// Apply wendet eine Aktion an.
func (g *State) Apply(seat int, a Action) (Event, error) {
	cards, err := g.Check(seat, a)
	if err != nil {
		return nil, err
	}
	p := g.Players[seat]
	switch a.Type {
	case "swap":
		h := slices.IndexFunc(p.Hand, func(c Card) bool { return c.ID == a.Card })
		card := p.Hand[h]
		p.Hand[h], p.Open[a.Slot] = *p.Open[a.Slot], &card
		p.Swapped = true
		return Event{"type": "swap", "seat": seat}, nil
	case "take":
		return g.collect(seat), nil
	case "flip":
		p.Hidden[a.Slot] = nil
		if canPlay(g.Pile, cards[0].R) {
			return g.resolve(seat, cards), nil
		}
		p.Hand = append(p.Hand, cards[0])
		return g.collect(seat), nil
	default: // play
		p.Hand = slices.DeleteFunc(p.Hand, func(c Card) bool { return slices.Contains(cards, c) })
		for i, c := range p.Open {
			if c != nil && slices.Contains(cards, *c) {
				p.Open[i] = nil
			}
		}
		return g.resolve(seat, cards), nil
	}
}

// collect: Stapel aufnehmen. Joker sind danach aus dem Spiel.
func (g *State) collect(seat int) Event {
	g.Turns++
	p, count := g.Players[seat], 0
	for _, c := range g.Pile {
		if c.R == Joker {
			g.Out = append(g.Out, c)
		} else {
			p.Hand = append(p.Hand, c)
			count++
		}
	}
	g.Pile = []Card{}
	g.Late = nil
	g.Cur = g.others(seat)[0]
	return Event{"type": "take", "seat": seat, "count": count}
}

func (g *State) resolve(seat int, cards []Card) Event {
	p, r := g.Players[seat], cards[0].R
	late := g.Phase == Play && seat != g.Cur
	again := []int{}
	if late { // die übrigen gleichen Karten bleiben weiter erlaubt
		for _, id := range g.Late.Cards {
			if !slices.ContainsFunc(cards, func(c Card) bool { return c.ID == id }) {
				again = append(again, id)
			}
		}
	}
	g.Late = nil
	g.Turns++
	g.Phase = Play
	p.Played = true
	g.Pile = append(g.Pile, cards...)

	bomb := topRun(g.Pile, r) >= bombSize
	burn := !bomb && r == 10
	clear := bomb || burn
	if clear {
		g.Out = append(g.Out, g.Pile...)
		g.Pile = []Card{}
	}
	for len(p.Hand) < handSize && len(g.Draw) > 0 {
		c := g.pop()
		p.Hand = append(p.Hand, c)
		if c.R == r {
			again = append(again, c.ID)
		}
	}

	rest := g.others(seat)
	ev := Event{"type": "play", "seat": seat, "r": r, "count": len(cards), "bomb": bomb, "burn": burn, "skipped": []int{}, "done": false, "late": late}
	if len(p.Hand) == 0 && countSlots(p.Open) == 0 && countSlots(p.Hidden) == 0 {
		p.Done = true
		ev["done"] = true
		g.Ranking = append(g.Ranking, seat)
		if len(rest) == 1 {
			g.Loser = rest[0]
			g.Ranking = append(g.Ranking, g.Loser)
			g.Phase = Over
			return ev
		}
	}
	// Jeder Gegner setzt höchstens einmal aus, danach ist man selbst wieder dran
	next, k := rest, 0
	if late { // die Spieler vor Cur haben schon ausgesetzt
		next = rest[slices.Index(rest, g.Cur):]
	}
	if r == 8 && !clear {
		k = min(len(cards), len(next))
	}
	ev["skipped"] = next[:k]
	switch {
	case !clear && k < len(next):
		g.Cur = next[k]
	case p.Done:
		g.Cur = rest[0]
	default:
		g.Cur = seat
	}
	if len(again) > 0 && g.Cur != seat {
		g.Late = &Late{Seat: seat, Cards: again}
	}
	return ev
}

// Masked liefert eine Kopie, in der alles verdeckt ist, was viewer nicht sehen darf.
func (g *State) Masked(viewer int) *State {
	hide := func(c Card) Card { return Card{ID: c.ID} }
	hideAll := func(cs []Card) []Card {
		out := make([]Card, len(cs))
		for i, c := range cs {
			out[i] = hide(c)
		}
		return out
	}
	m := *g
	if g.Late != nil && g.Late.Seat != viewer {
		m.Late = nil
	}
	m.Draw = hideAll(g.Draw)
	m.Players = make([]*Player, len(g.Players))
	for i, p := range g.Players {
		q := *p
		if i != viewer {
			q.Hand = hideAll(p.Hand)
		}
		q.Hidden = make([]*Card, len(p.Hidden))
		for k, c := range p.Hidden {
			if c != nil {
				h := hide(*c)
				q.Hidden[k] = &h
			}
		}
		m.Players[i] = &q
	}
	return &m
}
