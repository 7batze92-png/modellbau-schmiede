# Modellbau Schmiede

Browserbasierte Modellbau-Werkstatt für PC und Handy. Die App enthält Bausätze, Regale, Bauprojekte, Farbdatenbank, Lackierplan, Werkzeuge, Umbauten, Bautagebuch und Planung.

## App öffnen

Die Veröffentlichung erfolgt über GitHub Pages:
https://7batze92-png.github.io/modellbau-schmiede/

Auf dem iPhone in Safari „Teilen → Zum Home-Bildschirm“ wählen. Auf Android in Chrome „Zum Startbildschirm hinzufügen“ wählen. Die App speichert Daten im jeweiligen Browserprofil und kann nach dem ersten Laden offline verwendet werden.

## Bausatzsuche

Unter „Bausatzsuche“ Hersteller und Artikelnummer eingeben. Die Suche berücksichtigt auch Seriennummern und JAN-Barcodes sowie die eigene Sammlung. Teilnummern liefern mehrere Vorschläge. Vor der Übernahme bitte Modell und Maßstab prüfen.

Die mitgelieferten Referenzen für Tamiya, Revell, Fujimi und Aoshima stehen mit Quellen in `lib/manufacturer-data.json`. Sie bilden einen begrenzten lokalen Bestand ab. Bei fehlenden Treffern lässt sich die Suche bei Scalemates oder die Herstellerseite öffnen und der Bausatz anschließend manuell erfassen. Es erfolgt kein automatischer Online-Abgleich mit Scalemates.

Die Foto-Texterkennung wurde entfernt. Fotos für Bausätze und geplante Projekte bleiben verfügbar. Frühere private Scan-Referenzen bleiben für die Nummernsuche, Sicherungen und den verschlüsselten Geräteabgleich erhalten.

## Fahrzeug-Lackierungsplaner

Unter „Lackierplan → Fahrzeug gestalten“ wird nach Auswahl des Bausatzes eine zugeordnete Herstelleransicht geladen, sofern eine eindeutige Referenz vorliegt. Die Bildadressen und Quellen stehen in `lib/vehicle-views.json`. Artikelnummer, Hersteller und gegebenenfalls JAN und Maßstab dienen zur Zuordnung. Bei mehrdeutigen oder fehlenden Treffern lässt sich ein eigenes Fahrzeugfoto oder ein gespeichertes Bausatzbild verwenden.

Für einige Ansichten gibt es angenäherte, bearbeitbare Flächenvorschläge in `lib/vehicle-outlines.ts`. Weitere Flächen lassen sich einzeichnen. Beim Erstellen einer neuen Variante werden vorhandene Flächen desselben Bausatzes wiederverwendet. Herstellerbilder werden beim Öffnen vom jeweiligen Anbieter geladen und benötigen gegebenenfalls Internet.

## Vorhandene Werkstatt übernehmen

1. In der bisherigen [Modellbau Schmiede](https://model-workshop-atelier.turfyquail6.chatgpt.site/) oben auf „Sicherung & Geräte“ klicken.
2. „Sicherung exportieren“ wählen und die JSON-Datei sicher aufbewahren. Sie enthält persönliche Daten im Klartext.
3. In der GitHub-Pages-App „Sicherung & Geräte → Sicherung importieren“ wählen. Vorhandene lokale Daten werden nach Bestätigung ersetzt. Eine lokale Wiederherstellung bleibt verfügbar.

## Verschlüsselter Geräteabgleich

1. Das bereits angelegte [private Daten-Repository](https://github.com/7batze92-png/modellbau-schmiede-daten) verwenden.
2. Unter https://github.com/settings/personal-access-tokens/new einen Fine-grained Personal Access Token nur für dieses Daten-Repository erstellen. „Contents: Read and write“ erlauben. Ein Ablaufdatum wählen.
3. In der App unter „Sicherung & Geräte“ Repository, Token und eine lange Passphrase mit mindestens 12 Zeichen eintragen und die Verbindung prüfen. Bei einem leeren Daten-Repository wird der lokale Stand hochgeladen.
4. Auf dem zweiten Gerät dasselbe Repository und dieselbe Passphrase sowie einen gültigen Token eintragen. Bei einem vorhandenen Stand die gewünschte Richtung auswählen.

Die App verschlüsselt den Datenstand mit AES-GCM und einem über PBKDF2 abgeleiteten Schlüssel. Token und nicht exportierbarer Schlüssel werden im lokalen Browserprofil gespeichert. Wer Zugriff auf dieses Profil hat, kann unter Umständen auch auf die Daten zugreifen. Token und Passphrase niemals in Chat, Quellcode oder öffentliche Repositories eintragen. Frühere verschlüsselte Versionen können in der Git-Historie verbleiben.

Der Abgleich läuft beim Öffnen, nach Änderungen und regelmäßig bei sichtbarer, online geöffneter App. Bei gleichzeitigen Änderungen an beiden Geräten wird eine Auswahl angezeigt. Eine geschlossene App synchronisiert nicht im Hintergrund. Regelmäßige separate Sicherungen bleiben sinnvoll.

## Entwicklung

Node.js 24 verwenden.

```sh
npm ci
npm run dev:pages
npm run check
npm run build:pages
```

Der statische Build liegt in `dist-pages/`. GitHub Actions baut und veröffentlicht Änderungen auf `main` über den Workflow `pages.yml`. Unter Repository → Settings → Pages muss als Quelle „GitHub Actions“ eingestellt sein.
