# Pastello

Ein ruhiges Block-Puzzle in Pastell, ohne Werbung und ohne Tracking. Läuft als Web-App im Browser und lässt sich auf dem Handy zum Home-Bildschirm hinzufügen. Danach geht es auch offline.

- **Endlos:** Blöcke aufs Feld ziehen, Reihen und Spalten füllen, Combos sammeln, Highscore knacken.
- **Sammeln:** Level mit Farbzielen. Die gesuchten Farben abräumen, bevor die Züge ausgehen. Doppelsteine brauchen zwei Reihen.
- **Zeitjagd:** gegen die Uhr, jede volle Reihe bringt Zeit zurück.
- **Formen:** 18 Bilder aus allen Teilen genau zusammensetzen.

Fünf Pastell-Farbwelten (Rosé, Meer, Salbei, Lavendel, Abendrot) und eine eigene aus Grundfarbe und Vielfalt. Ein Regler stellt alle von blass bis kräftig. Alles hell oder als Nacht-Variante.

Highscores und Fortschritt bleiben auf dem jeweiligen Gerät.

## Entwickeln

Kein Build nötig. `npx serve` im Ordner starten, Tests laufen mit `npm test`.
Nach jeder Änderung an den Dateien `VERSION` in `sw.js` erhöhen, sonst sehen Handys die alte Fassung.

Schriften: DynaPuff und Nunito Sans, beide unter der SIL Open Font License (siehe `fonts/`).
