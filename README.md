<p align="center">
  <a href="https://scheisskopf.de"><img src="docs/banner.png" width="100%" alt="Scheißkopf – Einer verliert immer. Sechs Figuren am Stammtisch prosten, eine haut wütend auf den Tisch."></a>
</p>

<p align="center">
  <b>Das Kartenspiel aus Kneipe, Klassenfahrt und Ferienlager, jetzt im Browser.</b><br>
  Gewinnen ist nett. Hauptsache, du bist nicht der Letzte.
</p>

<p align="center">
  <a href="https://scheisskopf.de"><img src="docs/spielen.png" width="210" alt="Jetzt spielen auf scheisskopf.de"></a>
</p>

<p align="center">
  Kostenlos · ohne Anmeldung · ohne Werbung · ohne Cookies
</p>

![Eine Partie gegen Günter, Uschi und Kalle: In der Mitte liegt eine Vier, unten die eigenen Karten](docs/spiel.png)

## Warum du gleich noch eine Runde spielst

- 🃏 **Drei Spiele, ein Tisch.** Scheißkopf, Durak und Arschloch.
- 🤖 **Es ist immer jemand da.** Günter, Uschi, Kalle und ihre Freunde spielen mit, auch wenn sonst keiner Zeit hat.
- 🌍 **Online mit Freunden.** Namen eingeben, Lobby aufmachen, loslegen. Fehlt jemand, setzt sich ein Bot dazu.
- 👀 **Zuschauen erlaubt.** Wer schon raus ist oder zu spät kommt, schaut bei laufenden Partien zu.
- 🍺 **Emotes mit Ton.** Anstoßen, wenn es läuft. Auf den Tisch hauen, wenn nicht.
- 📱 **Als App aufs Handy.** Gegen Bots auch ohne Netz, online mit Mitteilung, wenn du dran bist.
- 🔒 **Kein Konto, kein Tracking.** Ein Name genügt.

## In 30 Sekunden erklärt

Werde deine Karten los: erst die Hand, dann die offenen, zuletzt die verdeckten, die du selbst nicht kennst. Lege gleich hoch oder höher. Kannst du nicht, nimmst du den ganzen Stapel. Wer am Ende als Letzter noch Karten hat, ist der **Scheißkopf**.

Und dann gibt es noch diese sechs:

![Die Sonderkarten 2, 3, 7, 8, 10 und Joker](docs/karten.png)

| Karte | Was sie anrichtet |
|:---:|---|
| **2** | Der Nächste darf alles legen |
| **3** | Weiterleiten, es zählt die Karte darunter |
| **7** | Der Nächste muss 7 oder niedriger legen |
| **8** | Ein Spieler pro 8 setzt aus |
| **10** | Stapel weg, du bist nochmal dran |
| **Joker** | Der Nächste nimmt auf, nur eine 3 hilft |

## Die drei Spiele

| Spiel | Spieler | Worum es geht | Regeln |
|---|:---:|---|---|
| **Scheißkopf** | 2 bis 8 | Karten loswerden und anderen den Stapel aufdrücken | [game.md](game.md) |
| **Durak** | 2 bis 6 | Angreifen, abwehren, weiterleiten. Trumpf sticht | [durak.md](durak.md) |
| **Arschloch** | 3 bis 7 | Vom Arschloch zum Präsidenten und schnell wieder zurück | [arschloch.md](arschloch.md) |

## Online spielen

1. **Online** wählen und einen Namen eingeben. Dein Browser merkt ihn sich.
2. **Hosten:** Höchstzahl der Spieler einstellen, in der Lobby Bots dazunehmen, starten.
3. **Beitreten:** den Namen des Hosts eingeben oder unter **Alle Spiele** eine offene Lobby aussuchen.
4. **Zuschauen:** in derselben Liste ein laufendes Spiel antippen.

Wie du das Spiel als App installierst, steht [weiter unten](#als-app-installieren).

---

# Für Entwickler

Pixelgrafik mit Three.js und TypeScript, Spielserver in Go. Der Server hat das letzte Wort, und niemand bekommt Karten geschickt, die er nicht sehen darf.

## Loslegen

Nötig sind [Bun](https://bun.sh) und [Go](https://go.dev/dl/).

```sh
bun install
bun run dev      # Frontend und Backend auf http://localhost:3000, beide laden bei Änderungen neu
bun run check    # Typprüfung und alle Tests (TypeScript und Go)
bun run build    # Client nach dist/
bun run start    # dist/ und Backend ohne Docker auf Port 3000
```

`PORT` ändert bei `dev` den Port.

## Mit Docker

```sh
docker compose up -d --build   # http://localhost:8080
```

Ein nginx ist als Einziges von außen erreichbar. Er liefert den Client aus und reicht `/ws` an den Spielserver weiter. `PORT=80 docker compose up -d` ändert den Port.

## So verhält sich der Server

- Namen sind eindeutig, solange jemand verbunden ist. Es gibt kein Passwort: Ein zufälliges Token im Browser weist den Spieler aus.
- Bricht die Verbindung ab, verbindet sich der Client neu. Nach 20 Sekunden spielt ein Bot weiter, bis der Mensch zurück ist.
- Die Liste zeigt jeden Raum, private Räume gibt es nicht. Zuschauer sehen keine einzige Hand. Alle im Raum sehen ein Auge mit der Zahl der Zuschauer, ein Tipp darauf zeigt die Namen.
- Emotes sehen alle am Tisch. Auch Zuschauer dürfen, ihre Figur erscheint mit Namen am linken Rand.
- Geht der Host, wird der nächste Mitspieler Host.
- Alles liegt im Arbeitsspeicher. Ein Neustart des Servers beendet laufende Partien.
- Es gibt noch kein Zeitlimit pro Zug.

## Als App installieren

Das Spiel ist eine PWA. Nötig ist **HTTPS**, nur `localhost` geht auch ohne. Der nginx im Docker spricht selbst nur http, davor gehört also ein Proxy mit Zertifikat (Caddy, Traefik, Cloudflare). Er muss den Header `Host` durchreichen.

- **Android (Chrome):** Menü ⋮, dann „App installieren“.
- **iPhone und iPad (Safari, ab iOS 16.4 mit Mitteilungen):** Teilen, dann „Zum Home-Bildschirm“.

Gegen Bots läuft die App auch offline. **Mitteilungen** schaltet jeder selbst in den Einstellungen ein, auf iOS erst in der installierten App. Sie kommen, wenn eine Online-Partie losgeht oder man dran ist und die App nicht offen hat. Einzurichten ist nichts: Der Server erzeugt seinen Schlüssel beim Start, die Clients melden sich danach neu an. Er muss dafür die Push-Dienste von Google, Apple, Mozilla und Microsoft erreichen.

In `bun run dev` gibt es keinen Service Worker. Zum Ausprobieren `bun run build` und `bun run start`.

## Recht und Suchmaschinen

- `/impressum/`, `/datenschutz/` und `/regeln/` sind eigene HTML-Seiten in `src/client/`. Das Menü verlinkt sie.
- **Neuer Eintrag im `localStorage`, neuer Dienst oder neue Daten am Server?** Dann die Datenschutzerklärung anpassen. Ein Test prüft, dass alle Einträge dort stehen.
- Die CSP in `docker/headers.conf` erlaubt nur den eigenen Server. Fremde Schriften, Skripte und Bilder blockiert der Browser.
- Der nginx im Container schreibt keine Zugriffslogs. Zugesagt sind höchstens 14 Tage, das muss der vorgelagerte Proxy einhalten.
- `src/client/static/` landet unverändert in `dist/`: `robots.txt`, `sitemap.xml`, Manifest, Vorschaubild `vorschau.png` (1200x630, erscheint beim Teilen eines Links), Lizenzen und die Icons. `bun run icons` erzeugt die Icons aus `render/art.ts`.
- `bun run banner` malt das Vorschaubild und die Bilder in `docs/` aus den Figuren und Karten des Spiels. Nur `docs/spiel.png` ist ein Bildschirmfoto. Ändert sich das Vorschaubild, am besten auch den Dateinamen ändern: Messenger und soziale Netze merken sich Bilder oft lange.

## Aufbau

```
server/       Go-Backend
  game/         Regeln, Spielstand, Bots von Scheißkopf
  durak/        dasselbe für Durak
  arschloch/    dasselbe für Arschloch
  lobby/        Tisch (Ablauf, Tempo), Räume, Spieleliste, WebSocket, Mitteilungen (push)
src/shared/   Spiellogik im Client, für Bot-Partien ohne Server und für Hinweise beim Legen
  cards, state      Karten und Spielstand (reine Daten)
  rules, game, bot  Regeln, Aktionen, Bots
  view              verdeckt, was ein Spieler nicht sehen darf
  protocol          Nachrichten zwischen Tisch und Client
  session, clock    lokaler Spieltisch, Gemeinsames in baseSession
  modes             welche Spiele es gibt
  durak/            Regeln, Spielstand, Bots, Tisch von Durak
  arschloch/        dasselbe für Arschloch
src/client/
  app, controller, input   Zustand, Züge, Maus und Tastatur
  settings          Ton, Ansagen, Ausrufe, Effekte an oder aus (localStorage)
  audio, sounds/    Ton abspielen, Tondateien (erzeugt)
  net/              local: Tisch im Browser, online: Verbindung zum Server, push: Mitteilungen
  sw.js             Service Worker: offline, Mitteilungen anzeigen
  render/           Three.js, Tisch, Karten, 3D-Titel, Schrift, Knöpfe, Textfelder
  table/            Kartenpositionen, Ruhelage der Karten im Stapel (pile) und Effekte
  ui/               Menü, Online und Lobby, Spieleliste, Zuschauer, Abstimmung, Spielanzeige, Regeln, Einstellungen, Ende
scripts/      dev (Start von allem), sw (Service Worker beim Build), icons (Favicon und App-Symbole), banner (Vorschaubild und Bilder der README), traces (Vorlagen für Go-Tests), sounds (Töne und Ansagen über ElevenLabs), figures und cards (Bildübersicht der Emotes und Karten)
sounds/       Seite zum Probehören
docker/       nginx
docs/         Bilder der README
```

## Datenfluss

```
Client --Action--> Tisch (prüft, rechnet) --TableView + TableEvent--> Client
```

- Der Tisch besitzt als Einziger den echten Spielstand: online `server/lobby/table.go`, allein `src/shared/session.ts`. Bei Durak sind es `server/lobby/durak.go` und `src/shared/durak/session.ts`, bei Arschloch die gleichnamigen Dateien.
- Jeder Spieler bekommt nur seine Sicht. Unbekannte Karten haben `r = 0`. Auch die Bots sehen nicht mehr.
- Der Client zeichnet die Sicht (`TableView`) und spielt zu Ereignissen (`TableEvent`) Effekte ab.

**Regeln ändern:** Sie stehen zweimal, in `src/shared` und in `server/game`, bei Durak in `src/shared/durak` und `server/durak`, bei Arschloch in `src/shared/arschloch` und `server/arschloch`. Beides ändern, dann `bun run traces`. Das schreibt Partien des Clients als Vorlage, und `go test` prüft, dass Go genauso spielt.
