# PLAY — Next Generation Workspace

## Public early-access state (7 Dec 2026)

- The public URL `/play-next/` launches the **existing Advanced game by default**. `?classic` is an explicit Classic opt-out.
- An English early-access / WIP modal appears on every page visit and closes via Okay; no dismissal is stored.
- **No new T010 art is published on main.** The 557×557 original aligned arena is staged only in the `play-next-development` branch pending joint visual approval.
- The old main game under `/chess/` remains unchanged.
- English is the working language of gameplay; German localization is planned after the English content is finalized.
- The `play-next/` public folder is a provisional URL slug, independent of the development branch name, and will be changed when the final name is chosen.

## Aktueller Build-Stand (07.12.2026)

Die gesamte ursprüngliche PLAY-Schach-Anwendung wurde nach `play-next/` kopiert: alle 28 Bestandsdateien sind vorhanden. Davon sind 27 **byteidentisch** zu `chess/`; nur die neue Kopie von `index.html` lädt zusätzlich die optionalen T010-Visual-Dateien.

- Spielbare Baseline unter `/play-next/` verwendet dieselben Regeln, dieselbe KI und dieselben Advanced-Klassen wie die bestehende Anwendung.
- `visual/t010.css` und `visual/t010.js` liefern einen **nicht-destruktiven, optionalen** Arena-Skin. Er wird **nur** aktiviert, wenn die freigegebene `assets/arena/t010-aligned.png` mit exakt 557×557 Pixeln vorhanden ist.
- **Noch offen:** Diese T010-PNG liegt bereits im separaten, herunterladbaren Asset-Paket vor, ist aber noch **nicht** auf GitHub hochgeladen. Die Online-Vorschau zeigt bis dahin weiterhin die Originalgestaltung.
- Rasterposition: x=84, y=89, Brett 384×384 px, 48 px/Feld. Keine neu generierten Ersatzbilder.
- `?classic` deaktiviert den T010-Skin.
- Die neue Pixelgestaltung der Karten, UI, Figuren und Effekte ist **erst begonnen, nicht freigegeben**. Das bisherige hochwertige Interaktionsverhalten bleibt maßgeblich.
- Ein vollständiger manueller Test im laufenden Browser steht noch aus. `chess/` und der bestehende Seiteneinstieg wurden nicht verändert.

> **Isolierter Entwicklungsbereich.** Der vorhandene Spielstand unter `/chess/` bleibt unverändert. Dieses Verzeichnis ist noch nicht mit `/index.html` oder GitHub Pages verlinkt; kein automatisches Deployment in den bestehenden Spielablauf.

## Grundlage

- **Visual Master:** T010 (freigegebene visuelle V1.0-Referenz)
- **Raster:** 8×8 Felder, 48×48 native Pixel/Feld, 384×384 Pixel Spielfeld
- **Arena:** Separat skalierte Umgebung mit rechtsmittigem Vortex
- **Grafik:** Präzise, plastische Top-down-Pixel-Art, Elfenbein und Obsidian als zukünftige Figurenmaterialien
- **Animation:** Kleine, handwerkliche Framefolgen mit **effektspezifischer** Geschwindigkeit; keine globale feste Framezeit
- **Bestandsschutz:** Keine Änderungen an Dateien unter `/chess/` ohne separate Freigabe

## Abgleich mit dem Bestand (07.12.2026)

| Bestand | Aufgabe | Wiederverwendung |
|---|---|---|
| `chess/rules.js` | `Chess.Core`, klassisches 8×8-Schach, Regel-Layer | Behalten; Quelle für Zustände und legale Züge |
| `chess/advanced/core.js` | Einzelne Figuren-IDs, Karten, Friedhof, Vortex, Advanced-Aktionen | Behalten; Zustände für den Renderer lesen |
| `chess/advanced/classes.js` | Erste Advanced-Klassen Archess/Unicorn/Fortress | Als bestehende frühe Implementierung berücksichtigen |
| `chess/app.js` | Anzeige, Klick/Drag, Übergänge, Feld-Effekte, Rundenfluss | Funktionale Konzepte übernehmen; nicht überschreiben |
| `chess/style.css` | Responsives Brett, bestehende Effekte und UI | Layoutanforderungen prüfen; neue Visuals isolieren |
| `chess/index.html` | Bestehender Einstieg, bei `?advanced` lädt Advanced-Modus | Nicht ändern oder umleiten |
| `chess/pieces/*.svg` | Aktuelle Figurengrafiken | Als Übergangs-Dummys nur in V2-Ansicht zulässig |

## Technische Erkenntnisse aus dem Code

1. **Schachkoordinaten:** Die Engine nutzt ein lineares Brettarray; der bestehende Renderer übersetzt Brettpositionen über `cellPos(sq)`, `sqAt(...)` und `place(...)` in Bildschirmkoordinaten. Alle visuellen Layer in V2 müssen **dieselbe** Orientierung und denselben Transform verwenden.
2. **DOM-Layer sind bereits vorhanden:** `#board`, `#pieces`, `#fx`; `cellFx(..., under)` kann Effekte vor bzw. hinter Figuren erzeugen. Das neue Rendering braucht keine zweite Spielengine.
3. **Grabstein-Ereignisse sind schon als Prototyp im bestehenden Spiel:** `buried(...)` erzeugt ein Loch, lässt eine Figur versinken und lässt einen Grabstein fallen. Nicht ersetzen; später mit Pixel-Art-Sprites neu visualisieren.
4. **Advanced-Status:** `g.at`, `g.units`, `g.grave`, `g.vortex` und `g.hand` können eine neue Anzeige speisen. Der Friedhof ist wiederbelebbar, der Vortex endgültig.
5. **Konfliktpunkt Layout:** Das bestehende `.board-wrap` ist **nur das Brett**. T010 enthält auch Architektur und Vortex außerhalb des Feldquadrats. Ein neuer `arena-stage`-Container muss deshalb das Brett exakt positionieren und die Umgebung separat führen, ohne bestehende Interaktionen auf die Außenmauern auszudehnen.
6. **Konfliktpunkt Animationsstil:** `app.js` verwendet bisher Web Animations mit weichen Easing-Kurven. Die neue Visualisierung soll dafür wenige Spriteframes mit eigenen Framezeiten anbieten, nicht die Spielmechanik verändern.

## Vorgeschlagene Struktur

```text
play-next/
  README.md                 # dieser geprüfte Ausgangspunkt
  app/                      # später: neuer, eigener Einstieg und Renderer
  adapters/                 # später: read-only Brücke zu Chess.Core / Chess.Adv
  assets/
    arena/                  # später: T010-stämmige Arena- und Brettgrafik
    pieces/                 # später: eigene Elfenbein-/Obsidian-Sprites
    effects/                # später: Grabstein, Vortex, Untergrund usw.
  tests/                    # später: Geometrie, Responsive, Spielfluss
```

**Hinweis:** Git speichert keine leeren Ordner; Unterverzeichnisse entstehen erst durch reale Dateien. Noch keine neuen Spielassets oder implementierte Renderer in diesem Ordner.

## Erster Vertical Slice

1. Eingrenztes V2-HTML mit T010-Arena, **ohne** die alte Spielseite zu verändern.
2. Eine einzige 8×8-Mapping-Funktion verbindet den Engine-Zug mit Feldpositionen und UI-Layern.
3. Klassische Figuren bleiben bis zur Freigabe neuer Figuren-Grafik Dummys.
4. Eine Figur auswählen und auf ein legales Feld ziehen; visuelle Position und Engine-Zustand müssen übereinstimmen.
5. Grabstein fällt als eigener Überlagerungs-Sprite über die Figur, verdeckt sie korrekt; Figur kann mit eigener Untergrundmaske verschwinden.
6. Erst nach visueller, technischer und spielmechanischer Prüfung Integration oder Umschaltung separat freigeben.

## Nicht tun

- Bestehendes Design T010 durch neu generiertes Brett ersetzen.
- Visuelle Felder gegenüber dem unveränderlichen 8×8-Raster verschieben.
- Figurensprites als freigegeben behandeln, solange es nur Dummys sind.
- Bestehende Regeln, Engine oder UI überschreiben.
- Ungefragt die GitHub-Pages-Einstiegsseite umstellen.
