# Visueller Adapter: T010

Kein Rewrite der Engine. Die kopierte Anwendung unter `play-next/` bleibt funktionsgleich.

* `visual/t010.css` verändert ausschließlich den Look, wenn die freigegebene Arena geladen wurde.
* `visual/t010.js` lädt `assets/arena/t010-aligned.png`, prüft **557×557** und aktiviert erst danach die Pixel-Art-Darstellung.
* Original-Arena-Tile-Ausschnitt: **x=84, y=89, 384×384**, also **8×8 Felder à 48px**.
* Das HTML-Brett, die Figuren-Positionen, Klickkoordinaten, Karten, Animationen und Regeln bleiben in der Original-App.
* `?classic` deaktiviert den Adapter jederzeit. Fehlt das Asset, bleibt der ursprüngliche Look erhalten.
* Die T010-PNG wird als **separate Produktionsdatei** verwaltet; sie ist noch **nicht** auf GitHub gespeichert. Nie eine neue Grafik als Ersatz generieren.
* Die vorhandenen SVG-Schachfiguren sind temporär. Nach der Abnahme der Arena kommen eigens gestaltete Sprites.
