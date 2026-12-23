# Sorbetto

Ein ruhiges Block-Puzzle in Pastell, ohne Werbung und ohne Tracking. Läuft als Web-App im Browser und lässt sich auf dem Handy zum Home-Bildschirm hinzufügen. Danach geht es auch offline.

- **Endlos:** Blöcke aufs Feld ziehen, Reihen und Spalten füllen, Combos sammeln, Highscore knacken.
- **Eisdiele:** Level mit Bestellungen. Die gewünschten Sorten abräumen, bevor die Züge ausgehen.
- **Schmelzzeit:** gegen die Uhr, jede volle Reihe bringt Zeit zurück.
- **Formen:** 18 Bilder aus allen Teilen genau zusammensetzen.

Highscores und Fortschritt bleiben auf dem jeweiligen Gerät.

## Entwickeln

Kein Build nötig. `npx serve` im Ordner starten, Tests laufen mit `npm test`.
Nach jeder Änderung an den Dateien `VERSION` in `sw.js` erhöhen, sonst sehen Handys die alte Fassung.

Schriften: DynaPuff und Nunito Sans, beide unter der SIL Open Font License (siehe `fonts/`).
