# Lebendes Haus für Home Assistant

Das eigene Haus in 3-D auf dem Wandpanel: Es zeigt live, was gerade passiert, spielt den Tag noch einmal ab, zeigt Fehler dort, wo sie sind, und macht Leitungen in der Wand sichtbar.

![Haus live](docs/vorschau-live.png)

Alle Bilder zeigen ein ausgedachtes Musterhaus.

## Was die Karte kann

| Ansicht | Inhalt |
| --- | --- |
| **Haus live** | Räume leuchten, wenn Licht an ist oder sich etwas bewegt. Links steht, was gerade aktiv ist und was zuletzt passiert ist. Antippen zeigt den Verlauf der letzten 24 Stunden. |
| **Aktivität** | Dieselben Einträge wie auf der Seite „Aktivität“ in Home Assistant, live und auf die Räume verteilt. Der Schieber unten spielt den Tag im Haus ab. |
| **Fehler finden** | Geräte ohne Verbindung, schwache Batterien und gemeldete Probleme, jeweils am richtigen Platz mit Tipp, Leitung und Sicherung. Hat ein Ausfall eine gemeinsame Ursache, steht nur sie da. |
| **Leitungen** | Schichten wie Strom und Netzwerk. Eine Leitung antippen zeigt den ganzen Weg bis zum Schrank, ein Schrank zeigt seine Belegung. |

Karte und Haus folgen dem hellen oder dunklen Modus von Home Assistant ([so sieht es hell aus](docs/vorschau-hell.png)).

Das Haus lässt sich drehen, zoomen, verschieben, aufklappen und durchschneiden, am Wandpanel mit großen Knöpfen für den Finger (antippen für einen kleinen Schritt, gedrückt halten für mehr), am Handy mit ein oder zwei Fingern. Gezeichnet wird nur, wenn sich etwas ändert.

![Rückblick](docs/vorschau-rueckblick.png)
![Fehler finden](docs/vorschau-fehler.png)
![Leitungen](docs/vorschau-leitungen.png)

## Einrichten

1. In HACS dieses Repository als eigenes Repository vom Typ „Dashboard“ eintragen und `ha-houselive-card` herunterladen.
2. Die Hausdatei `haus.svg` in Home Assistant unter **Medien**, Meine Medien, hochladen. Zum Ausprobieren geht [examples/musterhaus.svg](examples/musterhaus.svg).
3. Eine neue Ansicht anlegen und den Inhalt von [examples/wandpanel.yaml](examples/wandpanel.yaml) im YAML-Editor der Ansicht einfügen.

**Die eigene Hausdatei enthält den Bauplan.** Sie gehört unter „Medien“, wo man angemeldet sein muss, und nicht nach `/config/www`: Dort ist sie ohne Anmeldung abrufbar. Auch in ein öffentliches Repository gehört sie nicht.

## Optionen

Die Liste „Im Haus“ lässt Nebensächliches weg: Einstellungen eines Geräts und alles, was sich nach einem Neustart von Home Assistant nur neu meldet. Unter „Alles“ steht es weiterhin.

Pflicht ist nur `model`. Alles andere erklärt die [Beispiel-Ansicht](examples/wandpanel.yaml).

- **Räume** kommen aus den Bereichen in Home Assistant. Heißen sie anders als im Modell, hilft `areas`.
- **`markers`** setzt Geräte an einen festen Platz. Weitere Schalter: `short` (kurzer Name), `also` (weitere Entitäten, die dazugehören), `value` (Zahl daneben), `type` (z. B. `light` für einen Schalter, der ein Licht schaltet), `offline: hint` (nicht erreichbar ist nur ein Hinweis), `room`, `show: false`.
- **Symbole:** siehe [src/icons.js](src/icons.js).
- **`theme`**: `auto` (folgt Home Assistant), `light` oder `dark`. **`start_mode`**: `live`, `aktiv`, `fehler` oder `leitungen`.

Fehler aus dem Systemprotokoll zeigt Home Assistant nur Benutzern mit Administrator-Rechten. Zahlenwerte wie Temperaturen stehen nicht in der Aktivität von Home Assistant, ihr Verlauf erscheint beim Antippen.

## Eigenes Haus

Die Hausdatei ist ein SVG mit den Daten im Element `<metadata id="haus">`. [test/musterhaus.mjs](test/musterhaus.mjs) baut das Musterhaus und zeigt alle Felder: Geschosse, Räume, Flächen, Leitungen und Schränke, Maße in Metern. Bei Leitungen, die sich nicht berühren, helfen zwei freiwillige Angaben: `via` an einem Schrank nennt die Arten, die nur hindurchgehen, und `cables.links` verbindet je zwei Punkte, zum Beispiel die Ringe eines Heizkreises.

## Entwickeln

```
npm install
npm test
npm run build
NODE_PATH=$(npm root -g) node test/preview.mjs   # Bedientest im Browser, erzeugt docs/
```
