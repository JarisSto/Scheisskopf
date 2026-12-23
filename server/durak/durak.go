// Package durak enthält Regeln, Spielstand und Bots für Durak (siehe durak.md).
// Kein Timing, kein Netzwerk. Gegenstück im Client: src/shared/durak.
package durak

import (
	"errors"
	"slices"

	"scheisskopf/game"
)

const (
	MaxPlayers = 6
	handSize   = 6
	maxAttack  = 6
)

type Card = game.Card

type Player struct {
	Hand []Card `json:"hand"`
	Done bool   `json:"done"`
}

// Pair: Angriffskarte und die Karte, die sie schlägt.
type Pair struct {
	A Card  `json:"a"`
	D *Card `json:"d"`
}

// State ist der Spielstand, die Felder sind in src/shared/durak/state.ts erklärt.
type State struct {
	Players  []*Player `json:"players"`
	Draw     []Card    `json:"draw"` // Draw[0] ist die offene Trumpfkarte
	Trump    Card      `json:"trump"`
	Pairs    []Pair    `json:"pairs"`
	Out      []Card    `json:"out"`
	Attacker int       `json:"attacker"`
	Defender int       `json:"defender"`
	Throwers []int     `json:"throwers"` // direkte Nachbarn des Verteidigers
	Passed   []int     `json:"passed"`
	Taking   bool      `json:"taking"`
	Limit    int       `json:"limit"`
	Phase    string    `json:"phase"`
	Ranking  []int     `json:"ranking"`
	Loser    int       `json:"loser"` // -1 = offen oder unentschieden
	Turns    int       `json:"turns"`
}

// New mischt, teilt aus und bestimmt den ersten Angreifer.
func New(n int, rng game.Rng) *State {
	var d []Card
	for s := range 4 {
		for r := 6; r <= 14; r++ {
			d = append(d, Card{R: r, S: s})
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
	g := &State{Draw: d, Trump: d[0], Out: []Card{}, Ranking: []int{}, Loser: -1, Phase: game.Play}
	for range n {
		g.Players = append(g.Players, &Player{Hand: []Card{}})
	}
	for range handSize {
		for _, p := range g.Players {
			p.Hand = append(p.Hand, g.pop())
		}
	}
	// Der niedrigste Trumpf beginnt. Hat niemand einen, entscheidet der Zufall.
	first, low := rng.IntN(n), 99
	for seat, p := range g.Players {
		for _, c := range p.Hand {
			if c.S == g.Trump.S && c.R < low {
				low, first = c.R, seat
			}
		}
	}
	g.openBout(first)
	return g
}

func (g *State) pop() Card {
	c := g.Draw[len(g.Draw)-1]
	g.Draw = g.Draw[:len(g.Draw)-1]
	return c
}

func (g *State) openBout(attacker int) {
	g.Passed = []int{}
	g.Taking = false
	g.Pairs = []Pair{}
	g.aim(attacker)
}

// aim richtet den Angriff auf den Spieler nach attacker und bestimmt dessen Nachbarn.
func (g *State) aim(attacker int) {
	g.Attacker = attacker
	g.Defender = g.nextActive(attacker)
	g.Throwers = []int{attacker}
	if other := g.nextActive(g.Defender); other != attacker {
		g.Throwers = append(g.Throwers, other)
	}
	g.Limit = min(maxAttack, len(g.Players[g.Defender].Hand))
}

// ---- Regelfragen ----

func (g *State) beats(d, a Card) bool {
	if d.S == a.S {
		return d.R > a.R
	}
	return d.S == g.Trump.S
}

// nextActive: nächster Platz mit Karten. Ist keiner übrig, seat selbst.
func (g *State) nextActive(seat int) int {
	n := len(g.Players)
	for k := 1; k < n; k++ {
		if q := (seat + k) % n; !g.Players[q].Done {
			return q
		}
	}
	return seat
}

func (g *State) onTable(r int) bool {
	return slices.ContainsFunc(g.Pairs, func(p Pair) bool { return p.A.R == r || p.D != nil && p.D.R == r })
}

func (g *State) unbeaten() bool {
	return slices.ContainsFunc(g.Pairs, func(p Pair) bool { return p.D == nil })
}

func (g *State) settled() bool { return len(g.Pairs) > 0 && (g.Taking || !g.unbeaten()) }

func (g *State) mayThrow(seat int) bool {
	return slices.Contains(g.Throwers, seat) && !slices.Contains(g.Passed, seat)
}

func (g *State) canPass(seat int) bool {
	return g.Phase == game.Play && g.settled() && g.mayThrow(seat)
}

// Actors: Plätze, auf die das Spiel gerade wartet.
func (g *State) Actors() []int {
	switch {
	case g.Phase != game.Play:
		return nil
	case len(g.Pairs) == 0:
		return []int{g.Attacker}
	case !g.settled():
		return []int{g.Defender}
	}
	return slices.DeleteFunc(slices.Clone(g.Throwers), func(s int) bool { return !g.mayThrow(s) })
}

// BoutOver: Niemand kann oder will mehr, der Angriff wird abgerechnet.
func (g *State) BoutOver() bool {
	return g.Phase == game.Play && g.settled() && len(g.Actors()) == 0
}

// stuck: Nachbarn, die gar nichts nachlegen könnten.
func (g *State) stuck() []int {
	out := []int{}
	for _, s := range g.Throwers {
		if len(g.Pairs) >= g.Limit || !slices.ContainsFunc(g.Players[s].Hand, func(c Card) bool { return g.onTable(c.R) }) {
			out = append(out, s)
		}
	}
	return out
}

func (g *State) find(seat, id int) int {
	return slices.IndexFunc(g.Players[seat].Hand, func(c Card) bool { return c.ID == id })
}

// attackCards liefert die Karten zu den IDs, nil wenn der Angriff nicht erlaubt ist.
func (g *State) attackCards(seat int, ids []int) []Card {
	if g.Phase != game.Play || len(ids) == 0 || len(ids) > g.Limit-len(g.Pairs) {
		return nil
	}
	if len(g.Pairs) == 0 && seat != g.Attacker || !g.mayThrow(seat) {
		return nil
	}
	var cards []Card
	for i, id := range ids {
		h := g.find(seat, id)
		if h < 0 || slices.Contains(ids[:i], id) {
			return nil
		}
		c := g.Players[seat].Hand[h]
		if len(g.Pairs) > 0 && !g.onTable(c.R) || len(g.Pairs) == 0 && i > 0 && c.R != cards[0].R {
			return nil
		}
		cards = append(cards, c)
	}
	return cards
}

// transferCards liefert die Karten, mit denen der Verteidiger den Angriff weiterleitet, nil wenn das nicht erlaubt ist:
// nur derselbe Wert, solange nichts geschlagen ist, und nur wenn der Nächste genug Handkarten hat.
func (g *State) transferCards(seat int, ids []int) []Card {
	if g.Phase != game.Play || seat != g.Defender || g.Taking || len(g.Pairs) == 0 || len(ids) == 0 {
		return nil
	}
	to, r := g.nextActive(seat), g.Pairs[0].A.R
	if to == seat || len(g.Pairs)+len(ids) > min(maxAttack, len(g.Players[to].Hand)) {
		return nil
	}
	if slices.ContainsFunc(g.Pairs, func(p Pair) bool { return p.D != nil || p.A.R != r }) {
		return nil
	}
	var cards []Card
	for i, id := range ids {
		h := g.find(seat, id)
		if h < 0 || slices.Contains(ids[:i], id) || g.Players[seat].Hand[h].R != r {
			return nil
		}
		cards = append(cards, g.Players[seat].Hand[h])
	}
	return cards
}

// ---- Aktionen ----

// Fehler, die der Spieler zu sehen bekommt. Der Spielstand bleibt dabei unverändert.
var (
	errAttack   = errors.New("Diese Karten darfst du nicht legen")
	errDefend   = errors.New("Damit kannst du nicht schlagen")
	errTransfer = errors.New("Weiterleiten nicht erlaubt")
	errTake     = errors.New("Aufnehmen nicht erlaubt")
	errPass     = errors.New("Gerade nicht möglich")
	errUnknown  = errors.New("Unbekannte Aktion")
)

// Apply prüft eine Aktion und wendet sie an.
func (g *State) Apply(seat int, a game.Action) (game.Event, error) {
	p := g.Players[seat]
	switch a.Type {
	case "attack":
		cards := g.attackCards(seat, a.Cards)
		if cards == nil {
			return nil, errAttack
		}
		first := len(g.Pairs) == 0
		g.lay(p, cards)
		return game.Event{"type": "attack", "seat": seat, "count": len(cards), "first": first, "done": g.laid(seat)}, nil
	case "defend":
		h := g.find(seat, a.Card)
		if g.Phase != game.Play || seat != g.Defender || g.Taking || a.Slot < 0 || a.Slot >= len(g.Pairs) || h < 0 {
			return nil, errDefend
		}
		pair, card := &g.Pairs[a.Slot], p.Hand[h]
		if pair.D != nil || !g.beats(card, pair.A) {
			return nil, errDefend
		}
		pair.D = &card
		p.Hand = slices.Delete(p.Hand, h, h+1)
		trump := card.S == g.Trump.S && pair.A.S != g.Trump.S
		return game.Event{"type": "defend", "seat": seat, "trump": trump, "done": g.laid(seat)}, nil
	case "transfer":
		cards := g.transferCards(seat, a.Cards)
		if cards == nil {
			return nil, errTransfer
		}
		g.lay(p, cards)
		g.aim(seat)
		return game.Event{"type": "transfer", "seat": seat, "to": g.Defender, "count": len(cards), "done": g.laid(seat)}, nil
	case "take":
		if g.Phase != game.Play || seat != g.Defender || g.Taking || !g.unbeaten() {
			return nil, errTake
		}
		g.Turns++
		g.Taking = true
		g.Passed = g.stuck()
		return game.Event{"type": "giveUp", "seat": seat}, nil
	case "pass":
		if !g.canPass(seat) {
			return nil, errPass
		}
		g.Turns++
		g.Passed = append(g.Passed, seat)
		return game.Event{"type": "pass", "seat": seat}, nil
	}
	return nil, errUnknown
}

// lay legt Handkarten als Angriff auf den Tisch.
func (g *State) lay(p *Player, cards []Card) {
	for _, c := range cards {
		g.Pairs = append(g.Pairs, Pair{A: c})
	}
	p.Hand = slices.DeleteFunc(p.Hand, func(c Card) bool { return slices.Contains(cards, c) })
}

// laid: nach jeder gelegten Karte die Nachbarn neu fragen und prüfen, ob der Spieler fertig ist.
func (g *State) laid(seat int) bool {
	g.Turns++
	g.Passed = g.stuck()
	return g.finish(seat)
}

func (g *State) finish(seat int) bool {
	p := g.Players[seat]
	if p.Done || len(p.Hand) > 0 || len(g.Draw) > 0 {
		return false
	}
	p.Done = true
	g.Ranking = append(g.Ranking, seat)
	return true
}

// FinishBout rechnet den Angriff ab: abräumen oder aufnehmen, nachziehen, nächsten Angriff eröffnen.
// Nur erlaubt, wenn BoutOver gilt.
func (g *State) FinishBout() game.Event {
	defender, taking, n := g.Defender, g.Taking, len(g.Players)
	var cards []Card
	for _, p := range g.Pairs {
		cards = append(cards, p.A)
		if p.D != nil {
			cards = append(cards, *p.D)
		}
	}
	g.Turns++
	kind := "beaten"
	if taking {
		kind = "pickUp"
		g.Players[defender].Hand = append(g.Players[defender].Hand, cards...)
	} else {
		g.Out = append(g.Out, cards...)
	}
	g.Pairs = []Pair{}

	// Der Angreifer zieht zuerst, dann reihum, der Verteidiger zuletzt
	var order []int
	for k := range n {
		if s := (g.Attacker + k) % n; s != defender {
			order = append(order, s)
		}
	}
	order = append(order, defender)
	for _, s := range order {
		for p := g.Players[s]; len(p.Hand) < handSize && len(g.Draw) > 0; {
			p.Hand = append(p.Hand, g.pop())
		}
	}
	finished, left := []int{}, []int{}
	for _, s := range order {
		if g.finish(s) {
			finished = append(finished, s)
		}
		if !g.Players[s].Done {
			left = append(left, s)
		}
	}
	if len(left) < 2 {
		g.Phase = game.Over
		if len(left) == 1 {
			g.Loser = left[0]
			g.Ranking = append(g.Ranking, g.Loser)
		}
	} else if taking || g.Players[defender].Done {
		g.openBout(g.nextActive(defender))
	} else {
		g.openBout(defender)
	}
	return game.Event{"type": kind, "seat": defender, "count": len(cards), "finished": finished}
}

// Masked liefert eine Kopie, in der alles verdeckt ist, was viewer nicht sehen darf. Die Trumpfkarte liegt offen.
func (g *State) Masked(viewer int) *State {
	hide := func(cs []Card) []Card {
		out := make([]Card, len(cs))
		for i, c := range cs {
			out[i] = Card{ID: c.ID}
		}
		return out
	}
	m := *g
	m.Draw = hide(g.Draw)
	if len(g.Draw) > 0 {
		m.Draw[0] = g.Draw[0]
	}
	m.Players = make([]*Player, len(g.Players))
	for i, p := range g.Players {
		q := *p
		if i != viewer {
			q.Hand = hide(p.Hand)
		}
		m.Players[i] = &q
	}
	return &m
}
