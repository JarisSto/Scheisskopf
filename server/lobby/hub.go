// Package lobby verwaltet Spieler, Räume und laufende Partien und spricht mit den Clients.
package lobby

import (
	"cmp"
	crand "crypto/rand"
	"errors"
	"math/rand/v2"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"

	"scheisskopf/arschloch"
	"scheisskopf/durak"
	"scheisskopf/game"
)

const (
	maxRooms    = 500
	maxWatchers = 50 // je Raum
	// emotePause zwischen zwei Emotes, etwas kürzer als PAUSE im Client
	emotePause = 3500 * time.Millisecond
)

// emotes, wie Emote in protocol.ts
var emotes = []string{"prost", "wuetend", "idiot", "auslachen"}

// Spiele, wie Mode in protocol.ts
const (
	modeScheisskopf = "scheisskopf"
	modeDurak       = "durak"
	modeArschloch   = "arschloch"
)

// maxPlayers: 0 = unbekanntes Spiel
func maxPlayers(mode string) int {
	switch mode {
	case modeScheisskopf:
		return game.MaxPlayers
	case modeDurak:
		return durak.MaxPlayers
	case modeArschloch:
		return arschloch.MaxPlayers
	}
	return 0
}

func minPlayers(mode string) int {
	if mode == modeArschloch {
		return arschloch.MinPlayers
	}
	return game.MinPlayers
}

var botNames = []string{"Günter", "Uschi", "Kalle", "Rosi", "Horst", "Elke", "Manni"} // Index = Avatar, wie FIGURES im Client

// player ist ein Mensch. Das Token kennt nur sein Browser, damit findet er nach einem Abbruch zurück.
type player struct {
	token, name string
	conn        *client               // nil = gerade nicht verbunden
	room        *room                 // Raum, in dem er mitspielt
	watch       *room                 // Raum, in dem er zuschaut; höchstens eins von beiden ist gesetzt
	drops       int                   // Anzahl Abbrüche, entwertet alte Fristen
	away        bool                  // verbunden, aber die App ist nicht zu sehen
	sub         *webpush.Subscription // nil = will keine Mitteilungen
	origin      string                // Adresse, unter der er das Spiel geöffnet hat
	emoted      time.Time             // letztes Emote
}

type seat struct {
	name   string
	bot    bool
	avatar int
	// token bleibt nach dem Verlassen einer laufenden Partie stehen, damit man zurückkommen kann
	token string
	p     *player // nil bei Bots und wenn der Mensch gegangen ist
	// asked: Das Spiel wartet schon auf diesen Platz
	asked bool
}

type room struct {
	mode  string
	host  *player
	max   int
	seats []*seat
	table *table  // nil = noch in der Lobby
	last  []*seat // Arschloch: Rangfolge der letzten Runde
	// watchers schauen zu und sehen keine einzige Hand
	watchers []*player
}

// Hub hält den gesamten Zustand. Eine einzige Sperre schützt alles, auch die Timer der Tische.
type Hub struct {
	mu      sync.Mutex
	players map[string]*player // nach Token
	names   map[string]*player // nach kleingeschriebenem Namen
	rooms   []*room            // älteste zuerst
	// browsers haben die Spieleliste offen, listDue: eine neue Liste ist schon unterwegs
	browsers map[*client]bool
	listDue  bool
	// Grace: So lange wartet ein Platz auf jemanden, dessen Verbindung weg ist
	Grace time.Duration
	// Scale: 1 = normales Tempo, kleiner = schneller (Tests)
	Scale float64
	// pushKey: öffentlicher Schlüssel für die Clients, push verschickt eine Mitteilung
	pushKey string
	push    func(sub *webpush.Subscription, origin, text string)
}

func NewHub() *Hub {
	s := newPusher()
	return &Hub{players: map[string]*player{}, names: map[string]*player{}, browsers: map[*client]bool{}, Grace: 20 * time.Second, Scale: 1, pushKey: s.public, push: s.send}
}

type roomSeat struct {
	Seat
	Online bool `json:"online"`
}

type roomInfo struct {
	Mode   string     `json:"mode"`
	Me     int        `json:"me"`
	Host   int        `json:"host"`
	Max    int        `json:"max"`
	Status string     `json:"status"`
	Seats  []roomSeat `json:"seats"`
	// Watchers: Namen der Zuschauer
	Watchers []string `json:"watchers"`
}

type msg map[string]any

var (
	validName  = regexp.MustCompile(`^[A-Za-zÄÖÜäöüß0-9 .-]{2,12}$`)
	validToken = regexp.MustCompile(`^[A-Za-z0-9-]{16,64}$`)

	errHello    = errors.New("Name: 2 bis 12 Buchstaben oder Ziffern")
	errTaken    = errors.New("Der Name ist schon vergeben")
	errNoRoom   = errors.New("Unter dem Namen läuft kein Spiel")
	errRunning  = errors.New("Das Spiel läuft schon")
	errFull     = errors.New("Das Spiel ist voll")
	errHost     = errors.New("Das darf nur der Host")
	errInRoom   = errors.New("Du bist schon in einem Spiel")
	errFew      = errors.New("Mindestens 2 Spieler nötig")
	errFew3     = errors.New("Arschloch geht erst ab 3 Spielern")
	errMany     = errors.New("Für dieses Spiel seid ihr zu viele")
	errWatchers = errors.New("Hier schauen schon zu viele zu")
	errServer   = errors.New("Server ist voll, versuch es später")
)

func nameKey(s string) string { return strings.ToLower(s) }

func cleanName(s string) string { return strings.Join(strings.Fields(s), " ") }

// ---- Anmelden und Abmelden ----

func (h *Hub) hello(c *client, name, token string) (*player, error) {
	name = cleanName(name)
	if !validName.MatchString(name) || !validToken.MatchString(token) {
		return nil, errHello
	}
	p := h.players[token]
	if p == nil {
		p = &player{token: token}
	}
	// Im Spiel bleibt der alte Name
	if p.room == nil && p.watch == nil {
		if o := h.names[nameKey(name)]; o != nil && o != p {
			return nil, errTaken
		}
		delete(h.names, nameKey(p.name))
		p.name = name
		h.names[nameKey(name)] = p
		h.players[token] = p
	}
	if p.conn != nil && p.conn != c {
		p.conn.send(msg{"type": "replaced"})
		p.conn.close()
	}
	p.conn, p.away, p.origin = c, false, c.origin
	c.send(msg{"type": "welcome", "name": p.name, "pushKey": h.pushKey})
	r := cmp.Or(p.room, p.watch)
	if r == nil {
		c.send(msg{"type": "room", "room": nil})
		return p, nil
	}
	i := r.seatOf(p)
	h.sendRoom(r)
	if r.table != nil {
		if i >= 0 {
			r.table.setBot(i, false)
		}
		c.send(resync(r.table, i))
	}
	return p, nil
}

// gone: Verbindung ist weg. Der Platz bleibt eine Weile frei, dann übernimmt ein Bot.
func (h *Hub) gone(c *client) {
	delete(h.browsers, c)
	p := c.p
	if p == nil || p.conn != c {
		return
	}
	p.conn = nil
	p.drops++
	drop := p.drops
	r := cmp.Or(p.room, p.watch)
	if r == nil {
		h.forget(p)
		return
	}
	h.sendRoom(r)
	h.after(h.Grace, func() {
		if p.conn != nil || cmp.Or(p.room, p.watch) != r || p.drops != drop {
			return
		}
		if r.table == nil || p.watch == r {
			h.leave(p)
			return
		}
		r.table.setBot(r.seatOf(p), true)
		h.settle(r)
	})
}

func (h *Hub) forget(p *player) {
	delete(h.players, p.token)
	if h.names[nameKey(p.name)] == p {
		delete(h.names, nameKey(p.name))
	}
}

func (h *Hub) after(d time.Duration, fn func()) {
	time.AfterFunc(d, func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		fn()
	})
}

// ---- Räume ----

func (h *Hub) host(p *player, size int, mode string) error {
	switch {
	case p.room != nil || p.watch != nil:
		return errInRoom
	case maxPlayers(mode) == 0:
		return errNotNow
	case size < minPlayers(mode) || size > maxPlayers(mode):
		return errors.New(strconv.Itoa(minPlayers(mode)) + " bis " + strconv.Itoa(maxPlayers(mode)) + " Spieler")
	case len(h.rooms) >= maxRooms:
		return errServer
	}
	r := &room{mode: mode, host: p, max: size}
	h.rooms = append(h.rooms, r)
	p.room = r
	r.seats = []*seat{{name: p.name, avatar: -1, token: p.token, p: p}}
	h.sendRoom(r)
	return nil
}

// setMode: Der Host wechselt in der Lobby das Spiel.
func (h *Hub) setMode(p *player, mode string) error {
	if err := lobbyHost(p); err != nil {
		return err
	}
	r, most := p.room, maxPlayers(mode)
	switch {
	case most == 0:
		return errNotNow
	case len(r.seats) > most:
		return errMany
	}
	r.mode, r.max = mode, max(minPlayers(mode), min(r.max, most))
	h.sendRoom(r)
	return nil
}

// join: Beitreten über den Namen des Hosts (oder eines Mitspielers). Auch Zuschauer können sich so dazusetzen.
func (h *Hub) join(p *player, name string) error {
	if p.room != nil {
		return errInRoom
	}
	o := h.names[nameKey(cleanName(name))]
	if o == nil || o.room == nil {
		return errNoRoom
	}
	r := o.room
	if r.table != nil {
		// Wer aus der laufenden Partie gegangen ist, darf auf seinen Platz zurück
		i := slices.IndexFunc(r.seats, func(s *seat) bool { return s.token == p.token })
		if i < 0 {
			return errRunning
		}
		h.unwatch(p, r)
		r.seats[i].p, r.seats[i].name = p, p.name
		r.table.seats[i].Name = p.name
		p.room = r
		h.sendRoom(r)
		r.table.setBot(i, false)
		p.conn.send(resync(r.table, i))
		return nil
	}
	if len(r.seats) >= r.max {
		return errFull
	}
	h.unwatch(p, r)
	p.room = r
	r.seats = append(r.seats, &seat{name: p.name, avatar: r.freeAvatar(true), token: p.token, p: p})
	h.sendRoom(r)
	return nil
}

// watchRoom: Zuschauen über den Namen des Hosts. Wer dort noch einen Platz hat, bekommt ihn zurück.
func (h *Hub) watchRoom(p *player, name string) error {
	if p.room != nil || p.watch != nil {
		return errInRoom
	}
	o := h.names[nameKey(cleanName(name))]
	if o == nil || o.room == nil {
		return errNoRoom
	}
	r := o.room
	if r.hasSeat(p) {
		return h.join(p, name)
	}
	if len(r.watchers) >= maxWatchers {
		return errWatchers
	}
	p.watch = r
	r.watchers = append(r.watchers, p)
	h.sendRoom(r)
	if r.table != nil {
		p.conn.send(resync(r.table, -1))
	}
	return nil
}

// unwatch: p setzt sich in Raum `to` und schaut nirgends mehr zu.
func (h *Hub) unwatch(p *player, to *room) {
	if old := p.watch; old != nil {
		old.dropWatcher(p)
		if old != to { // `to` bekommt gleich ohnehin den neuen Stand
			h.sendRoom(old)
		}
	}
}

func (r *room) dropWatcher(p *player) {
	if p.watch == r {
		p.watch = nil
		r.watchers = slices.DeleteFunc(r.watchers, func(o *player) bool { return o == p })
	}
}

// hasSeat: p ist aus der laufenden Partie gegangen und kann zurück.
func (r *room) hasSeat(p *player) bool {
	return p != nil && r.table != nil && slices.ContainsFunc(r.seats, func(s *seat) bool { return s.token == p.token })
}

func (h *Hub) addBot(p *player) error {
	r := p.room
	if err := lobbyHost(p); err != nil {
		return err
	}
	if len(r.seats) >= r.max {
		return errFull
	}
	a := r.freeAvatar(false)
	names := slices.Clone(botNames)
	if a >= 0 {
		names = slices.Insert(names, 0, botNames[a])
	}
	for i := 1; i <= game.MaxPlayers; i++ {
		names = append(names, "Bot "+strconv.Itoa(i))
	}
	i := slices.IndexFunc(names, func(n string) bool {
		return !slices.ContainsFunc(r.seats, func(s *seat) bool { return nameKey(s.name) == nameKey(n) })
	})
	r.seats = append(r.seats, &seat{name: names[i], bot: true, avatar: a})
	h.sendRoom(r)
	return nil
}

// remove: Der Host nimmt einen Bot oder Mitspieler aus der Lobby.
func (h *Hub) remove(p *player, i int) error {
	r := p.room
	if err := lobbyHost(p); err != nil {
		return err
	}
	if i < 0 || i >= len(r.seats) || r.seats[i].p == p {
		return errNotNow
	}
	if o := r.seats[i].p; o != nil {
		h.leave(o)
		if o.conn != nil {
			o.conn.send(msg{"type": "error", "message": "Der Host hat dich entfernt"})
		}
		return nil
	}
	r.seats = slices.Delete(r.seats, i, i+1)
	h.sendRoom(r)
	return nil
}

func lobbyHost(p *player) error {
	switch {
	case p.room == nil || p.room.table != nil:
		return errNotNow
	case p.room.host != p:
		return errHost
	}
	return nil
}

// toLobby: nach dem Ende zurück in den Warteraum. Verlassene Plätze werden frei.
func (h *Hub) toLobby(p *player) error {
	r := p.room
	if r == nil || r.table == nil || r.table.status != "end" {
		return errNotNow
	}
	if r.host != p {
		return errHost
	}
	old := r.table
	r.table, r.last = nil, nil
	if old.arschloch != nil {
		for _, i := range old.arschloch.Ranking {
			r.last = append(r.last, r.seats[i])
		}
	}
	for i := len(r.seats) - 1; i >= 0; i-- {
		s := r.seats[i]
		if s.bot || (s.p != nil && !old.seats[i].Bot) {
			continue
		}
		if s.p != nil {
			s.p.room = nil
			h.forget(s.p)
		}
		r.seats = slices.Delete(r.seats, i, i+1)
	}
	h.sendRoom(r)
	return nil
}

func (h *Hub) start(p *player) error {
	if p.room != nil && p.room.table != nil { // Nochmal
		if err := h.toLobby(p); err != nil {
			return err
		}
	}
	if err := lobbyHost(p); err != nil {
		return err
	}
	r := p.room
	if len(r.seats) < minPlayers(r.mode) {
		if r.mode == modeArschloch {
			return errFew3
		}
		return errFew
	}
	var seed [32]byte
	crand.Read(seed[:])
	t := &table{mode: r.mode, prev: r.standing(), rng: rand.New(rand.NewChaCha8(seed))}
	for _, s := range r.seats {
		t.seats = append(t.seats, Seat{Name: s.name, Bot: s.bot, Avatar: s.avatar})
	}
	t.after = func(d time.Duration, fn func()) {
		h.after(time.Duration(float64(d)*h.Scale), func() {
			if r.table == t {
				fn()
			}
		})
	}
	t.emit = func(ev game.Event) {
		for i, s := range r.seats {
			if s.p != nil && s.p.conn != nil {
				s.p.conn.send(msg{"type": "update", "view": t.viewFor(i), "event": ev})
			}
		}
		for _, p := range r.watchers {
			if p.conn != nil {
				p.conn.send(msg{"type": "update", "view": t.viewFor(-1), "event": ev})
			}
		}
		h.alert(r, t, ev)
	}
	r.table = t
	h.sendRoom(r)
	t.start()
	return nil
}

// standing: Rangfolge der letzten Runde als Plätze. Wer gegangen ist, fällt heraus.
// Sitzt jemand Neues am Tisch, geht es ohne Tausch von vorn los.
func (r *room) standing() []int {
	out := []int{}
	for _, s := range r.last {
		if i := slices.Index(r.seats, s); i >= 0 {
			out = append(out, i)
		}
	}
	if len(out) != len(r.seats) {
		return nil
	}
	return out
}

// leave: Spieler oder Zuschauer verlässt den Raum. In einer laufenden Partie spielt ein Bot für den Spieler weiter.
func (h *Hub) leave(p *player) {
	if w := p.watch; w != nil {
		w.dropWatcher(p)
		if p.conn != nil {
			p.conn.send(msg{"type": "room", "room": nil})
		} else {
			h.forget(p)
		}
		h.sendRoom(w)
		return
	}
	r := p.room
	if r == nil {
		return
	}
	i := r.seatOf(p)
	p.room = nil
	if r.table == nil {
		r.seats = slices.Delete(r.seats, i, i+1)
	} else {
		r.seats[i].p = nil
		r.table.setBot(i, true)
	}
	if p.conn != nil {
		p.conn.send(msg{"type": "room", "room": nil})
	} else {
		h.forget(p)
	}
	h.settle(r)
}

// settle: Host bestimmen und Räume ohne Menschen schließen.
func (h *Hub) settle(r *room) {
	present := func(p *player) bool {
		return p != nil && p.room == r && (p.conn != nil || r.table == nil || !r.table.seats[r.seatOf(p)].Bot)
	}
	if !present(r.host) {
		i := slices.IndexFunc(r.seats, func(s *seat) bool { return present(s.p) && s.p.conn != nil })
		if i < 0 {
			i = slices.IndexFunc(r.seats, func(s *seat) bool { return present(s.p) })
		}
		if i < 0 {
			h.rooms = slices.DeleteFunc(h.rooms, func(o *room) bool { return o == r })
			r.table = nil // hält auch alle Timer an
			for _, s := range r.seats {
				if s.p != nil {
					s.p.room = nil
					h.forget(s.p)
				}
			}
			r.seats = nil
			for _, p := range slices.Clone(r.watchers) {
				r.dropWatcher(p)
				if p.conn == nil {
					h.forget(p)
					continue
				}
				p.conn.send(msg{"type": "room", "room": nil})
				p.conn.send(msg{"type": "error", "message": "Das Spiel ist zu Ende, alle sind gegangen"})
			}
			h.listChanged()
			return
		}
		r.host = r.seats[i].p
	}
	h.sendRoom(r)
}

// resync: ganzer Tisch für jemanden, der (wieder) dazukommt
func resync(t *table, i int) msg {
	return msg{"type": "update", "view": t.viewFor(i), "event": nil, "resync": true}
}

// emote zeigt allen im Raum ein Emote von p, auch ihm selbst. Zuschauer haben Platz -1.
// Zu schnelle fallen still weg.
func (h *Hub) emote(p *player, name string) error {
	r := cmp.Or(p.room, p.watch)
	if r == nil || r.table == nil || r.table.status != "game" || !slices.Contains(emotes, name) {
		return errNotNow
	}
	if time.Since(p.emoted) < emotePause {
		return nil
	}
	p.emoted = time.Now()
	m := msg{"type": "emote", "seat": r.seatOf(p), "name": p.name, "emote": name}
	for _, s := range r.seats {
		if s.p != nil && s.p.conn != nil {
			s.p.conn.send(m)
		}
	}
	for _, w := range r.watchers {
		if w.conn != nil {
			w.conn.send(m)
		}
	}
	return nil
}

func (r *room) seatOf(p *player) int {
	return slices.IndexFunc(r.seats, func(s *seat) bool { return s.p == p })
}

// freeAvatar: Menschen bekommen Figuren von hinten, Bots von vorne. -1 = Standardbild
func (r *room) freeAvatar(human bool) int {
	for k := range botNames {
		if human {
			k = len(botNames) - 1 - k
		}
		if !slices.ContainsFunc(r.seats, func(s *seat) bool { return s.avatar == k }) {
			return k
		}
	}
	return -1
}

func (h *Hub) sendRoom(r *room) {
	h.listChanged()
	info := roomInfo{Mode: r.mode, Host: r.seatOf(r.host), Max: r.max, Status: "lobby", Watchers: []string{}}
	for _, p := range r.watchers {
		info.Watchers = append(info.Watchers, p.name)
	}
	if r.table != nil {
		info.Status = "game"
	}
	for _, s := range r.seats {
		info.Seats = append(info.Seats, roomSeat{Seat{s.name, s.bot, s.avatar}, s.bot || (s.p != nil && s.p.conn != nil)})
	}
	for i, s := range r.seats {
		if s.p != nil && s.p.conn != nil {
			info.Me = i
			s.p.conn.send(msg{"type": "room", "room": info})
		}
	}
	info.Me = -1
	for _, p := range r.watchers {
		if p.conn != nil {
			p.conn.send(msg{"type": "room", "room": info})
		}
	}
}
