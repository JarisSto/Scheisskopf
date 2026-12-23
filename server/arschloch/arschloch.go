// Package arschloch enthält Regeln, Spielstand und Bots für Arschloch (siehe arschloch.md).
// Kein Timing, kein Netzwerk. Gegenstück im Client: src/shared/arschloch.
package arschloch

import (
	"errors"
	"slices"

	"scheisskopf/game"
)

const (
	MinPlayers = 3
	MaxPlayers = 7
	highest    = 15
	swapping   = "swap"
)

type Card = game.Card

type Player struct {
	Hand []Card `json:"hand"`
	Done bool   `json:"done"`
}

// Swap: Kartentausch zwischen zwei Plätzen vor der Runde. Die Karten kennen nur die beiden.
type Swap struct {
	High  int    `json:"high"` // fragt einmal nach einem Wert und sucht aus, was zurückgeht
	Low   int    `json:"low"`
	Count int    `json:"count"` // so viele Karten wechseln höchstens
	Ask   int    `json:"ask"`   // gefragter Wert, 0 = noch nicht gefragt
	Got   []Card `json:"got"`   // leer nach der Anfrage = Tausch fällt aus
	Given []Card `json:"given"` // genauso viele wie Got, leer = noch nicht ausgesucht
}

// Top: zuletzt gelegte Karten, die es zu überbieten gilt.
type Top struct {
	Seat  int `json:"seat"`
	Count int `json:"count"`
	R     int `json:"r"`
}

// State ist der Spielstand, die Felder sind in src/shared/arschloch/state.ts erklärt.
type State struct {
	Players []*Player `json:"players"`
	Trick   []Card    `json:"trick"`
	Top     *Top      `json:"top"`
	Out     []Card    `json:"out"`
	Cur     int       `json:"cur"` // -1 = Stich vorbei, Tausch oder Ende
	Passed  []int     `json:"passed"`
	Phase   string    `json:"phase"`
	Swaps   []Swap    `json:"swaps"`
	Prev    []int     `json:"prev"`
	Ranking []int     `json:"ranking"`
	Loser   int       `json:"loser"` // -1 = offen
	Turns   int       `json:"turns"`
}

// strength: 3 ist die niedrigste Karte, die 2 schlägt sogar das Ass.
func strength(r int) int {
	if r == 2 {
		return highest
	}
	return r
}

// New mischt und teilt aus. prev ist die Rangfolge der letzten Runde (leer = erste Runde):
// Damit wird vor dem Spiel getauscht, und das Arschloch kommt raus.
func New(n int, prev []int, rng game.Rng) *State {
	var d []Card
	for s := range 4 {
		for r := 2; r <= 14; r++ {
			d = append(d, Card{R: r, S: s})
		}
	}
	for i := len(d) - 1; i > 0; i-- {
		j := rng.IntN(i + 1)
		d[i], d[j] = d[j], d[i]
	}
	g := &State{Trick: []Card{}, Out: []Card{}, Cur: -1, Passed: []int{}, Phase: game.Play, Swaps: []Swap{}, Prev: append([]int{}, prev...), Ranking: []int{}, Loser: -1}
	for range n {
		g.Players = append(g.Players, &Player{Hand: []Card{}})
	}
	// Geht es nicht auf, haben einige eine Karte mehr. Wer das ist, entscheidet der Zufall.
	offset := rng.IntN(n)
	for i, c := range d {
		c.ID = i // erst nach dem Mischen, damit die ID nichts über die Karte verrät
		seat := (offset + i) % n
		p := g.Players[seat]
		p.Hand = append(p.Hand, c)
		if len(prev) == 0 && c.R == 3 && c.S == 3 {
			g.Cur = seat // Wer die Kreuz 3 hat, fängt an
		}
	}
	if len(prev) == 0 {
		return g
	}
	g.Phase = swapping
	g.Swaps = append(g.Swaps, Swap{High: prev[0], Low: prev[n-1], Count: 2, Got: []Card{}, Given: []Card{}})
	if n > 3 {
		g.Swaps = append(g.Swaps, Swap{High: prev[1], Low: prev[n-2], Count: 1, Got: []Card{}, Given: []Card{}})
	}
	return g
}

// pending: Es fehlt noch die Anfrage oder das, was dafür zurückgeht.
func (s *Swap) pending() bool { return s.Ask == 0 || len(s.Given) < len(s.Got) }

// endSwap: Haben alle gefragt und zurückgegeben, geht es los.
func (g *State) endSwap() {
	if len(g.Actors()) == 0 {
		g.Phase, g.Cur = game.Play, g.Prev[len(g.Prev)-1]
	}
}

func (p *Player) remove(cards []Card) {
	p.Hand = slices.DeleteFunc(p.Hand, func(c Card) bool { return slices.Contains(cards, c) })
}

// ---- Regelfragen ----

// nextToAct: Wer als Nächster antworten muss, -1 = niemand mehr. Wer zu wenige Karten hat, wird übersprungen.
func (g *State) nextToAct(seat int) int {
	if g.Top == nil || strength(g.Top.R) == highest {
		return -1
	}
	n := len(g.Players)
	for k := 1; k < n; k++ {
		s := (seat + k) % n
		if s == g.Top.Seat {
			return -1
		}
		if !slices.Contains(g.Passed, s) && len(g.Players[s].Hand) >= g.Top.Count {
			return s
		}
	}
	return -1
}

// TrickOver: Niemand kann oder will mehr überbieten, der Stich wird abgeräumt.
func (g *State) TrickOver() bool { return g.Phase == game.Play && g.Cur < 0 }

// openSwap: Tausch, bei dem dieser Platz noch fragen (Ask ist 0) oder Karten aussuchen muss.
func (g *State) openSwap(seat int) *Swap {
	if g.Phase == swapping {
		for i := range g.Swaps {
			if s := &g.Swaps[i]; s.High == seat && s.pending() {
				return s
			}
		}
	}
	return nil
}

// Actors: Plätze, auf die das Spiel gerade wartet.
func (g *State) Actors() []int {
	var out []int
	if g.Phase == swapping {
		for _, s := range g.Swaps {
			if s.pending() {
				out = append(out, s.High)
			}
		}
	} else if g.Phase == game.Play && g.Cur >= 0 {
		out = append(out, g.Cur)
	}
	return out
}

// pick liefert die Handkarten zu den IDs, nil wenn eine fehlt oder doppelt ist.
func (g *State) pick(seat int, ids []int) []Card {
	var cards []Card
	for i, id := range ids {
		h := slices.IndexFunc(g.Players[seat].Hand, func(c Card) bool { return c.ID == id })
		if h < 0 || slices.Contains(ids[:i], id) {
			return nil
		}
		cards = append(cards, g.Players[seat].Hand[h])
	}
	return cards
}

// playCards liefert die Karten zu den IDs, nil wenn der Zug nicht erlaubt ist.
func (g *State) playCards(seat int, ids []int) []Card {
	if g.Phase != game.Play || g.Cur != seat {
		return nil
	}
	cards := g.pick(seat, ids)
	if cards == nil || slices.ContainsFunc(cards, func(c Card) bool { return c.R != cards[0].R }) {
		return nil
	}
	if g.Top != nil && (len(cards) != g.Top.Count || strength(cards[0].R) <= strength(g.Top.R)) {
		return nil
	}
	return cards
}

// ---- Aktionen ----

// Fehler, die der Spieler zu sehen bekommt. Der Spielstand bleibt dabei unverändert.
var (
	errAsk     = errors.New("Danach kannst du nicht fragen")
	errGive    = errors.New("Diese Karten kannst du nicht abgeben")
	errPlay    = errors.New("Diese Karten darfst du nicht legen")
	errPass    = errors.New("Du musst eine Karte legen")
	errUnknown = errors.New("Unbekannte Aktion")
)

// Apply prüft eine Aktion und wendet sie an.
func (g *State) Apply(seat int, a game.Action) (game.Event, error) {
	p := g.Players[seat]
	switch a.Type {
	case "ask":
		s := g.openSwap(seat)
		if s == nil || s.Ask != 0 || a.R < 2 || a.R > 14 {
			return nil, errAsk
		}
		s.Ask = a.R
		from := g.Players[s.Low]
		for _, c := range from.Hand {
			if c.R == a.R && len(s.Got) < s.Count {
				s.Got = append(s.Got, c)
			}
		}
		from.remove(s.Got)
		p.Hand = append(p.Hand, s.Got...)
		g.Turns++
		g.endSwap()
		return game.Event{"type": "ask", "seat": seat, "to": s.Low, "r": a.R, "count": len(s.Got)}, nil
	case "give":
		s := g.openSwap(seat)
		if s == nil || s.Ask == 0 || len(a.Cards) != len(s.Got) {
			return nil, errGive
		}
		cards := g.pick(seat, a.Cards)
		if cards == nil {
			return nil, errGive
		}
		s.Given = cards
		p.remove(cards)
		g.Players[s.Low].Hand = append(g.Players[s.Low].Hand, cards...)
		g.Turns++
		g.endSwap()
		return game.Event{"type": "give", "seat": seat, "to": s.Low, "count": len(cards)}, nil
	case "play":
		cards := g.playCards(seat, a.Cards)
		if cards == nil {
			return nil, errPlay
		}
		first, r := g.Top == nil, cards[0].R
		p.remove(cards)
		g.Trick = append(g.Trick, cards...)
		g.Top = &Top{Seat: seat, Count: len(cards), R: r}
		g.Turns++
		if len(p.Hand) == 0 {
			p.Done = true
			g.Ranking = append(g.Ranking, seat)
		}
		var left []int
		for s, q := range g.Players {
			if !q.Done {
				left = append(left, s)
			}
		}
		if len(left) < 2 {
			g.Phase, g.Cur, g.Loser = game.Over, -1, left[0]
			g.Ranking = append(g.Ranking, g.Loser)
		} else {
			g.Cur = g.nextToAct(seat)
		}
		return game.Event{"type": "lay", "seat": seat, "count": len(cards), "r": r, "first": first, "done": p.Done}, nil
	case "pass":
		if g.Phase != game.Play || g.Cur != seat || g.Top == nil {
			return nil, errPass
		}
		g.Passed = append(g.Passed, seat)
		g.Turns++
		g.Cur = g.nextToAct(seat)
		return game.Event{"type": "pass", "seat": seat}, nil
	}
	return nil, errUnknown
}

// FinishTrick räumt den Stich ab. Wer zuletzt gelegt hat, kommt raus, oder der Nächste nach ihm, falls er fertig ist.
// Nur erlaubt, wenn TrickOver gilt.
func (g *State) FinishTrick() game.Event {
	seat, count := g.Top.Seat, len(g.Trick)
	g.Out = append(g.Out, g.Trick...)
	g.Trick, g.Top, g.Passed = []Card{}, nil, []int{}
	for g.Cur = seat; g.Players[g.Cur].Done; {
		g.Cur = (g.Cur + 1) % len(g.Players)
	}
	g.Turns++
	return game.Event{"type": "trick", "seat": seat, "count": count}
}

// Masked liefert eine Kopie, in der alles verdeckt ist, was viewer nicht sehen darf.
func (g *State) Masked(viewer int) *State {
	hide := func(cs []Card) []Card {
		out := make([]Card, len(cs))
		for i, c := range cs {
			out[i] = Card{ID: c.ID}
		}
		return out
	}
	m := *g
	m.Players = make([]*Player, len(g.Players))
	for i, p := range g.Players {
		q := *p
		if i != viewer {
			q.Hand = hide(p.Hand)
		}
		m.Players[i] = &q
	}
	m.Swaps = slices.Clone(g.Swaps)
	for i := range m.Swaps {
		if s := &m.Swaps[i]; viewer != s.High && viewer != s.Low {
			s.Got, s.Given = hide(s.Got), hide(s.Given)
		}
	}
	return &m
}
