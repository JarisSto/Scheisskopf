package lobby

import (
	"cmp"
	"context"
	"encoding/json"
	"net/http"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"
	"github.com/coder/websocket"

	"scheisskopf/game"
)

const (
	maxMessage = 4096
	pingEvery  = 25 * time.Second
	timeout    = 10 * time.Second
)

// client ist eine WebSocket-Verbindung.
type client struct {
	out  chan []byte
	stop context.CancelFunc
	p    *player // nil bis zum hello
	// origin: Adresse des Spiels aus Sicht des Browsers
	origin string
}

// send stellt eine Nachricht in die Warteschlange. Wer nicht hinterherkommt, fliegt raus und verbindet sich neu.
func (c *client) send(m msg) {
	b, err := json.Marshal(m)
	if err != nil {
		panic(err) // nur eigene Datentypen
	}
	select {
	case c.out <- b:
	default:
		c.stop()
	}
}

// close trennt, nachdem die Warteschlange geschrieben ist.
func (c *client) close() {
	select {
	case c.out <- nil:
	default:
		c.stop()
	}
}

type request struct {
	Type   string                `json:"type"`
	Name   string                `json:"name"`
	Token  string                `json:"token"`
	Max    int                   `json:"max"`
	Mode   string                `json:"mode"`
	Seat   int                   `json:"seat"`
	Emote  string                `json:"emote"`
	Action json.RawMessage       `json:"action"`
	On     bool                  `json:"on"`
	Sub    *webpush.Subscription `json:"sub"`
}

// ServeHTTP nimmt eine WebSocket-Verbindung an und liest, bis sie endet.
func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	ws, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	defer ws.CloseNow()
	ws.SetReadLimit(maxMessage)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	c := &client{out: make(chan []byte, 128), stop: cancel, origin: "https://" + r.Host}
	go c.write(ctx, ws)
	defer func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		h.gone(c)
	}()
	for {
		_, data, err := ws.Read(ctx)
		if err != nil {
			return
		}
		req := request{Seat: -1}
		if json.Unmarshal(data, &req) != nil {
			return
		}
		h.handle(c, req)
	}
}

func (c *client) write(ctx context.Context, ws *websocket.Conn) {
	defer c.stop()
	ping := time.NewTicker(pingEvery)
	defer ping.Stop()
	limited := func(fn func(context.Context) error) error {
		wait, done := context.WithTimeout(ctx, timeout)
		defer done()
		return fn(wait)
	}
	for {
		var err error
		select {
		case <-ctx.Done():
			return
		case b := <-c.out:
			if b == nil {
				ws.Close(websocket.StatusNormalClosure, "")
				return
			}
			err = limited(func(ctx context.Context) error { return ws.Write(ctx, websocket.MessageText, b) })
		case <-ping.C:
			err = limited(ws.Ping)
		}
		if err != nil {
			return
		}
	}
}

func (h *Hub) handle(c *client, req request) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if err := h.dispatch(c, req); err != nil {
		c.send(msg{"type": "error", "message": err.Error()})
	}
}

func (h *Hub) dispatch(c *client, req request) error {
	if req.Type == "hello" {
		if c.p != nil && (c.p.token != req.Token || c.p.conn != c) {
			return errNotNow
		}
		p, err := h.hello(c, req.Name, req.Token)
		if err == nil {
			c.p = p
		}
		return err
	}
	if req.Type == "list" { // geht auch ohne Namen
		h.browse(c, req.On)
		return nil
	}
	p := c.p
	if p == nil || p.conn != c {
		return errNotNow
	}
	switch req.Type {
	case "host":
		return h.host(p, req.Max, cmp.Or(req.Mode, modeScheisskopf))
	case "mode":
		return h.setMode(p, req.Mode)
	case "join":
		return h.join(p, req.Name)
	case "watch":
		return h.watchRoom(p, req.Name)
	case "leave":
		h.leave(p)
		return nil
	case "addBot":
		return h.addBot(p)
	case "remove":
		return h.remove(p, req.Seat)
	case "start":
		return h.start(p)
	case "lobby":
		return h.toLobby(p)
	case "away":
		p.away = req.On
		return nil
	case "push":
		if req.Sub != nil && !validSub(req.Sub) {
			return errNotNow
		}
		p.sub = req.Sub
		return nil
	case "emote":
		return h.emote(p, req.Emote)
	case "action":
		if p.room == nil || p.room.table == nil {
			return errNotNow
		}
		a := game.NewAction()
		if json.Unmarshal(req.Action, &a) != nil {
			return errNotNow
		}
		return p.room.table.act(p.room.seatOf(p), a)
	}
	return errNotNow
}
