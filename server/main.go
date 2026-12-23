// Server für Scheißkopf: WebSocket unter /ws, dazu wahlweise die fertigen Dateien des Clients.
package main

import (
	"cmp"
	"io"
	"log"
	"net/http"
	"os"
	"time"

	"scheisskopf/lobby"
)

func main() {
	mux := http.NewServeMux()
	mux.Handle("/ws", lobby.NewHub())
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { io.WriteString(w, "ok") })
	if dir := os.Getenv("STATIC_DIR"); dir != "" {
		mux.Handle("/", http.FileServer(http.Dir(dir)))
	}
	if os.Getenv("EXIT_WITH_PARENT") != "" {
		// Der Dev-Starter hält stdin offen. Endet er, egal wie, endet auch dieser Prozess.
		go func() {
			io.Copy(io.Discard, os.Stdin)
			os.Exit(0)
		}()
	}
	addr := os.Getenv("HOST") + ":" + cmp.Or(os.Getenv("PORT"), "8080")
	log.Printf("Spielserver läuft auf %s", addr)
	srv := &http.Server{Addr: addr, Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
