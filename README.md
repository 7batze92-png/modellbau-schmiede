# Modellbau Schmiede

Browserbasierte Modellbau-Werkstatt für PC und Handy. Die App enthält Bausätze, Regale, Bauprojekte, Farbdatenbank, Lackierplan, Werkzeuge, Umbauten, Bautagebuch und Planung.

## App öffnen

Die Veröffentlichung erfolgt über GitHub Pages:
https://7batze92-png.github.io/modellbau-schmiede/

Auf dem iPhone in Safari „Teilen → Zum Home-Bildschirm“ wählen. Auf Android in Chrome „Zum Startbildschirm hinzufügen“ wählen. Die App speichert Daten im jeweiligen Browserprofil und kann nach dem ersten Laden offline verwendet werden. Die Texterkennung lädt ihre Sprachdateien beim ersten Scan herunter.

## Vorhandene Werkstatt übernehmen

1. In der bisherigen [Modellbau Schmiede](https://model-workshop-atelier.turfyquail6.chatgpt.site/) oben auf „Sicherung & Geräte“ klicken.
2. „Sicherung exportieren“ wählen und die JSON-Datei sicher aufbewahren. Sie enthält persönliche Daten im Klartext.
3. In der GitHub-Pages-App „Sicherung & Geräte → Sicherung importieren“ wählen. Vorhandene lokale Daten werden nach Bestätigung ersetzt. Eine lokale Wiederherstellung bleibt verfügbar.

## Verschlüsselter Geräteabgleich

1. Ein separates **privates** GitHub-Repository anlegen, etwa `modellbau-schmiede-daten`, und mit einer README initialisieren.
2. Unter https://github.com/settings/personal-access-tokens/new einen Fine-grained Personal Access Token nur für dieses Daten-Repository erstellen. „Contents: Read and write“ erlauben. Ein Ablaufdatum wählen.
3. In der App unter „Sicherung & Geräte“ Repository, Token und eine lange Passphrase mit mindestens 12 Zeichen eintragen und die Verbindung prüfen. Bei einem leeren Daten-Repository wird der lokale Stand hochgeladen.
4. Auf dem zweiten Gerät dasselbe Repository und dieselbe Passphrase sowie einen gültigen Token eintragen. Bei einem vorhandenen Stand die gewünschte Richtung auswählen.

Die App verschlüsselt den Datenstand mit AES-GCM und einem über PBKDF2 abgeleiteten Schlüssel. Token und nicht exportierbarer Schlüssel werden im lokalen Browserprofil gespeichert. Wer Zugriff auf dieses Profil hat, kann unter Umständen auch auf die Daten zugreifen. Token und Passphrase niemals in Chat, Quellcode oder öffentliche Repositories eintragen. Frühere verschlüsselte Versionen können in der Git-Historie verbleiben.

Der Abgleich läuft beim Öffnen, nach Änderungen und regelmäßig bei sichtbarer, online geöffneter App. Bei gleichzeitigen Änderungen an beiden Geräten wird eine Auswahl angezeigt. Eine geschlossene App synchronisiert nicht im Hintergrund. Regelmäßige separate Sicherungen bleiben sinnvoll.

## Entwicklung

Node.js 22.13 oder neuer verwenden.

```sh
npm install
npm run dev:pages
npm run build:pages
```

Der statische Build liegt in `dist-pages/`. GitHub Actions baut und veröffentlicht Änderungen auf `main` über den Workflow `pages.yml`. Unter Repository → Settings → Pages muss als Quelle „GitHub Actions“ eingestellt sein.

Die zusätzliche Sites-/Worker-Variante bleibt mit `npm run dev` und `npm run build` verfügbar. Sie nutzt serverseitige Anmeldung und D1. GitHub Pages stellt ausschließlich den statischen Build bereit.
