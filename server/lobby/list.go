package lobby

import "time"

// Spieleliste: alle Räume für jeden, der sie gerade offen hat.

const (
	maxListed = 100
	// listEvery: Änderungen in dieser Zeit gehen zusammen raus
	listEvery = 300 * time.Millisecond
)

type listedRoom struct {
	// Host: Über diesen Namen tritt man bei oder schaut zu
	Host     string `json:"host"`
	Mode     string `json:"mode"`
	Status   string `json:"status"`
	Seats    int    `json:"seats"`
	Max      int    `json:"max"`
	Watchers int    `json:"watchers"`
	// Mine: Hier wartet noch ein Platz auf den Empfänger
	Mine bool `json:"mine"`
}

func (h *Hub) browse(c *client, on bool) {
	if !on {
		delete(h.browsers, c)
		return
	}
	h.browsers[c] = true
	h.sendList(c)
}

func (h *Hub) listChanged() {
	if h.listDue || len(h.browsers) == 0 {
		return
	}
	h.listDue = true
	h.after(listEvery, func() {
		h.listDue = false
		for c := range h.browsers {
			h.sendList(c)
		}
	})
}

// sendList: erst Lobbys mit freiem Platz, dann der Rest, jeweils die neuesten zuerst.
func (h *Hub) sendList(c *client) {
	list := []listedRoom{}
	for _, joinable := range []bool{true, false} {
		for i := len(h.rooms) - 1; i >= 0 && len(list) < maxListed; i-- {
			r := h.rooms[i]
			if (r.table == nil && len(r.seats) < r.max) != joinable {
				continue
			}
			e := listedRoom{Host: r.host.name, Mode: r.mode, Status: "lobby", Seats: len(r.seats), Max: r.max, Watchers: len(r.watchers), Mine: r.hasSeat(c.p)}
			if r.table != nil {
				e.Status = "game"
			}
			list = append(list, e)
		}
	}
	c.send(msg{"type": "rooms", "rooms": list})
}
