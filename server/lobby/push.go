package lobby

import (
	"log"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"

	"scheisskopf/game"
)

// Mitteilungen an Spieler, die die App gerade nicht offen haben.

// pusher verschickt Web-Push. Der Schlüssel gilt bis zum Neustart, danach melden sich die Clients neu an.
type pusher struct {
	public, private string
	client          *http.Client
}

func newPusher() *pusher {
	private, public, err := webpush.GenerateVAPIDKeys()
	if err != nil {
		panic(err) // nur ohne Zufallsquelle
	}
	return &pusher{public, private, &http.Client{Timeout: 10 * time.Second}}
}

// send blockiert nicht. origin nennt den Push-Diensten den Betreiber, Apple verlangt das.
func (s *pusher) send(sub *webpush.Subscription, origin, text string) {
	go func() {
		res, err := webpush.SendNotification([]byte(text), sub, &webpush.Options{
			HTTPClient: s.client, Subscriber: origin, VAPIDPublicKey: s.public, VAPIDPrivateKey: s.private,
			TTL: 60, Urgency: webpush.UrgencyHigh,
		})
		if err != nil {
			log.Printf("Mitteilung nicht verschickt: %v", err)
			return
		}
		res.Body.Close()
		if res.StatusCode >= 300 {
			log.Printf("Mitteilung abgelehnt: %s", res.Status)
		}
	}()
}

// pushHosts: Die Adresse kommt vom Client. Nur bekannte Dienste, sonst ließe sich der Server überallhin schicken.
var pushHosts = []string{"fcm.googleapis.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"}

func validSub(s *webpush.Subscription) bool {
	u, err := url.Parse(s.Endpoint)
	return err == nil && u.Scheme == "https" && u.Port() == "" && slices.ContainsFunc(pushHosts, func(h string) bool {
		return u.Host == h || h[0] == '.' && strings.HasSuffix(u.Host, h)
	})
}

// alert meldet Abwesenden, dass die Partie losgeht oder sie dran sind, einmal pro Wartezeit.
func (h *Hub) alert(r *room, t *table, ev game.Event) {
	for i, s := range r.seats {
		turn := t.waitsFor(i)
		text := ""
		if ev["type"] == "deal" {
			text = "Das Spiel geht los"
		} else if turn && !s.asked {
			text = "Du bist dran"
		}
		s.asked = turn
		if p := s.p; text != "" && p != nil && p.sub != nil && (p.conn == nil || p.away) {
			h.push(p.sub, p.origin, text)
		}
	}
}
