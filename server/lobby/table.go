package lobby

import (
	"errors"
	"math/rand/v2"
	"slices"
	"time"

	"scheisskopf/arschloch"
	"scheisskopf/durak"
	"scheisskopf/game"
)

// Seat ist ein Platz, wie ihn die Clients sehen (protocol.ts).
type Seat struct {
	Name string `json:"name"`
	// Bot: Der Server spielt für diesen Platz, auch als Vertretung für jemanden, der weg ist.
	Bot    bool `json:"bot"`
	Avatar int  `json:"avatar"`
}

type reveal struct {
	Seat  int         `json:"seat"`
	Cards []game.Card `json:"cards"`
}

// view ist der Tisch aus Sicht eines Platzes. Unbekannte Karten haben r = 0. Me = -1: Zuschauer.
type view struct {
	Mode       string           `json:"mode"`
	Me         int              `json:"me"`
	Seats      []Seat           `json:"seats"`
	Status     string           `json:"status"`
	Votes      []*int           `json:"votes"`
	Game       *game.State      `json:"game"`
	Durak      *durak.State     `json:"durak"`
	Arschloch  *arschloch.State `json:"arschloch"`
	StartRanks []int            `json:"startRanks"`
	Reveal     *reveal          `json:"reveal"`
}

// table ist eine laufende Partie: besitzt den Spielstand, steuert Bots und Tempo.
// Gegenstück zu src/shared/session.ts. Alle Aufrufe laufen unter der Sperre des Hubs.
type table struct {
	mode      string
	seats     []Seat
	status    string // vote, game, end
	votes     []*int
	game      *game.State      // nur bei Scheißkopf
	durak     *durak.State     // nur bei Durak
	arschloch *arschloch.State // nur bei Arschloch
	prev      []int            // Arschloch: Rangfolge der letzten Runde, leer = erste Runde
	reveal    *reveal
	rng       *rand.Rand
	// after führt fn später unter der Sperre aus, solange der Tisch besteht
	after func(d time.Duration, fn func())
	// emit schickt jedem Platz seine Sicht
	emit func(ev game.Event)
}

var errNotNow = errors.New("Gerade nicht möglich")

func ms(n float64) time.Duration { return time.Duration(n * float64(time.Millisecond)) }

func (t *table) between(a, b float64) time.Duration { return ms(a + t.rng.Float64()*(b-a)) }

func (t *table) start() {
	switch t.mode {
	case modeDurak:
		t.dealDurak()
		return
	case modeArschloch:
		t.dealArschloch()
		return
	}
	t.votes = make([]*int, len(t.seats))
	if d := game.DecksFor(len(t.seats)); d > 0 {
		t.deal(d)
		return
	}
	t.status = "vote"
	t.emit(nil)
	for i, s := range t.seats {
		if s.Bot {
			t.botVote(i, ms(700+float64(i)*400))
		}
	}
}

func (t *table) botVote(seat int, d time.Duration) {
	t.after(d, func() {
		if t.seats[seat].Bot {
			decks := 2
			if t.rng.Float64() < 0.35 {
				decks = 1
			}
			t.vote(seat, decks)
		}
	})
}

func (t *table) vote(seat, decks int) error {
	if t.status != "vote" || t.votes[seat] != nil || (decks != 1 && decks != 2) {
		return errors.New("Abstimmen nicht möglich")
	}
	t.votes[seat] = &decks
	t.emit(game.Event{"type": "vote", "seat": seat})
	two := 0
	for _, v := range t.votes {
		if v == nil {
			return nil
		}
		if *v == 2 {
			two++
		}
	}
	t.after(ms(1300), func() {
		if two*2 > len(t.votes) {
			t.deal(2)
		} else {
			t.deal(1)
		}
	})
	return nil
}

func (t *table) deal(decks int) {
	t.game = game.New(len(t.seats), decks, t.rng)
	t.status = "game"
	t.emit(game.Event{"type": "deal"})
	for i := range t.seats {
		t.after(t.between(2500, 6000), func() {
			if !t.seats[i].Bot || t.game.Phase != game.Start || t.reveal != nil {
				return
			}
			if a, ok := game.BotSwap(t.game.Masked(i), i); ok {
				t.act(i, a)
			}
		})
	}
	t.after(t.between(9000, 13000), t.botsStart)
}

// botsStart: Wer zuerst legt, fängt an. Hat kein Bot eine Startkarte, warten sie auf einen Menschen.
func (t *table) botsStart() {
	if t.game.Phase != game.Start || t.reveal != nil {
		return
	}
	starts := t.game.StartRanks()
	for _, i := range t.rng.Perm(len(t.seats)) {
		if !t.seats[i].Bot {
			continue
		}
		if a, ok := game.BotStart(t.game.Masked(i), i, starts); ok {
			t.act(i, a)
			return
		}
	}
	t.after(ms(1000), t.botsStart)
}

// act prüft eine Aktion und führt sie aus. Unerlaubtes ändert nichts.
func (t *table) act(seat int, a game.Action) error {
	switch t.mode {
	case modeDurak:
		return t.actDurak(seat, a)
	case modeArschloch:
		return t.actArschloch(seat, a)
	}
	if a.Type == "vote" {
		return t.vote(seat, a.Decks)
	}
	if t.status != "game" || t.reveal != nil {
		return errNotNow
	}
	cards, err := t.game.Check(seat, a)
	if err != nil {
		return err
	}
	if a.Type != "flip" && (a.Type != "play" || !t.game.ClearsPile(cards)) {
		t.commit(seat, a)
		return nil
	}
	// Karten liegen kurz sichtbar auf dem Stapel, bevor der Zug ausgewertet wird
	t.reveal = &reveal{Seat: seat, Cards: cards}
	t.emit(game.Event{"type": "reveal", "seat": seat})
	wait := 600.0
	if a.Type == "flip" {
		wait = 950
	}
	t.after(ms(wait*max(0.6, t.pace())), func() { t.reveal = nil; t.commit(seat, a) })
	return nil
}

func (t *table) commit(seat int, a game.Action) {
	ev, err := t.game.Apply(seat, a)
	if err != nil {
		return
	}
	t.emit(ev)
	if t.game.Phase == game.Over {
		t.after(ms(1600), func() { t.status = "end"; t.emit(game.Event{"type": "end"}) })
	} else if a.Type != "swap" {
		t.botTurn()
	}
}

// botTurn plant den Zug, falls ein Bot dran ist, und das Zwischenwerfen der Bots.
// Wer schneller ist, macht den anderen Plan hinfällig.
func (t *table) botTurn() {
	g := t.game
	if g.Phase != game.Play {
		return
	}
	turn, late := g.Turns, g.Late
	plan := func(d time.Duration, seat int, choose func(g *game.State) (game.Action, bool)) {
		t.after(ms(float64(d.Milliseconds())*t.pace()), func() {
			if g.Turns != turn || g.Phase != game.Play || t.reveal != nil || !t.seats[seat].Bot {
				return
			}
			if a, ok := choose(g.Masked(seat)); ok {
				t.act(seat, a)
			}
		})
	}
	if cur := g.Cur; t.seats[cur].Bot {
		wait := t.between(1100, 1650)
		if late != nil && !t.seats[late.Seat].Bot { // Menschen Zeit zum Zwischenwerfen lassen
			wait = t.between(2600, 3200)
		}
		plan(wait, cur, func(g *game.State) (game.Action, bool) { return game.BotTurn(g, cur, t.rng), true })
	}
	if late != nil && t.seats[late.Seat].Bot {
		plan(t.between(700, 1800), late.Seat, func(g *game.State) (game.Action, bool) { return game.BotLate(g, late.Seat) })
	}
}

// setBot übergibt einen Platz an den Server oder zurück an den Menschen.
func (t *table) setBot(seat int, on bool) {
	if t.seats[seat].Bot == on {
		return
	}
	t.seats[seat].Bot = on
	t.emit(nil)
	if !on {
		return
	}
	switch t.mode {
	case modeDurak:
		t.nextDurak(0)
		return
	case modeArschloch:
		t.nextArschloch(0)
		return
	}
	if t.status == "vote" && t.votes[seat] == nil {
		t.botVote(seat, ms(700))
	} else if t.status == "game" {
		t.botTurn()
	}
}

// pace: Sind alle Menschen fertig, spielen die Bots schneller zu Ende.
func (t *table) pace() float64 {
	for i, s := range t.seats {
		if !s.Bot && !t.done(i) {
			return 1
		}
	}
	return 0.35
}

func (t *table) done(seat int) bool {
	switch t.mode {
	case modeDurak:
		return t.durak.Players[seat].Done
	case modeArschloch:
		return t.arschloch.Players[seat].Done
	}
	return t.game.Players[seat].Done
}

// waitsFor: Ohne diesen Menschen geht es nicht weiter.
func (t *table) waitsFor(seat int) bool {
	switch {
	case t.seats[seat].Bot:
		return false
	case t.status == "vote":
		return t.votes[seat] == nil
	case t.mode == modeDurak:
		return slices.Contains(t.durak.Actors(), seat)
	case t.mode == modeArschloch:
		return slices.Contains(t.arschloch.Actors(), seat)
	}
	return t.game.Phase == game.Play && t.game.Cur == seat
}

func (t *table) viewFor(seat int) view {
	v := view{Mode: t.mode, Me: seat, Seats: t.seats, Status: t.status, Votes: t.votes, StartRanks: []int{}, Reveal: t.reveal}
	if t.durak != nil {
		v.Durak = t.durak.Masked(seat)
	}
	if t.arschloch != nil {
		v.Arschloch = t.arschloch.Masked(seat)
	}
	if t.game != nil {
		v.Game = t.game.Masked(seat)
		if t.game.Phase == game.Start {
			v.StartRanks = t.game.StartRanks()
		}
	}
	return v
}
