package lobby

import (
	"testing"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"
)

const testSub = `{"type":"push","sub":{"endpoint":"https://web.push.apple.com/abc","keys":{"p256dh":"x","auth":"y"}}}`

func TestPushOnlyWhenAway(t *testing.T) {
	h, url := setup(t)
	h.Grace = time.Minute
	pushed := make(chan string, 100)
	h.push = func(_ *webpush.Subscription, _, text string) { pushed <- text }
	a := dial(t, url, "Jaris")
	a.send(`{"type":"host","max":2,"mode":"durak"}`)
	a.until("Raum", a.seats(1))
	b := dial(t, url, "Mia")
	b.send(testSub)
	b.send(`{"type":"join","name":"Jaris"}`)
	b.until("drin", b.seats(2))
	a.send(testSub)
	b.send(`{"type":"away","on":true}`)
	// Die Antwort auf eine unerlaubte Anfrage zeigt, dass away angekommen ist
	b.send(`{"type":"addBot"}`)
	b.wantErr(errHost)
	a.send(`{"type":"start"}`)
	a.until("Karten", func() bool { return a.view != nil })
	select {
	case text := <-pushed:
		if text != "Das Spiel geht los" {
			t.Errorf("Text %q", text)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("keine Mitteilung")
	}
	if len(pushed) > 0 {
		t.Error("auch der Anwesende bekam eine Mitteilung")
	}
}

func TestPushOncePerTurn(t *testing.T) {
	h := NewHub()
	n := 0
	h.push = func(_ *webpush.Subscription, _, _ string) { n++ }
	one := 1
	r := &room{seats: []*seat{{p: &player{sub: &webpush.Subscription{}}}}}
	tb := &table{status: "vote", votes: []*int{nil}, seats: []Seat{{}}}
	h.alert(r, tb, nil)
	h.alert(r, tb, nil)
	if n != 1 {
		t.Fatalf("%d Mitteilungen statt einer", n)
	}
	tb.votes[0] = &one
	h.alert(r, tb, nil)
	tb.votes[0] = nil
	h.alert(r, tb, nil)
	if n != 2 {
		t.Errorf("%d Mitteilungen statt zwei", n)
	}
}

func TestPushHosts(t *testing.T) {
	for url, want := range map[string]bool{
		"https://fcm.googleapis.com/fcm/send/x": true, "https://web.push.apple.com/x": true,
		"https://updates.push.services.mozilla.com/x": true, "https://wns2-db5p.notify.windows.com/x": true,
		"http://fcm.googleapis.com/x": false, "https://localhost/x": false, "https://evilfcm.googleapis.com/x": false,
		"https://fcm.googleapis.com.evil.de/x": false, "https://fcm.googleapis.com:22/x": false,
	} {
		if validSub(&webpush.Subscription{Endpoint: url}) != want {
			t.Errorf("%s: erwartet %v", url, want)
		}
	}
}
