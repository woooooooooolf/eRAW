<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="eRAW-Symbol">
</p>

<h1 align="center">eRAW</h1>

<p align="center">RAW-Bildbetrachter, Diagnosewerkzeug und Formatkonverter für die Inbetriebnahme von SoCs und Bildsensoren.</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="Lizenz"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · Deutsch
</p>

## Screenshots

![eRAW-Hauptfenster auf Deutsch](docs/images/readme-main-de.png)


## Download

Laden Sie die Anwendung für Windows x64 oder Ubuntu 24.04 x64 von [GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest) herunter und lesen Sie die zugehörigen Hinweise.

Veröffentlicht werden eine eigenständige Windows-EXE und Linux-DEB/AppImage, jeweils mit eigener `.sha256`, ohne zusätzliches Archiv. Historische Dateien bleiben unverändert. Die EXE ist nicht Authenticode-signiert; Windows kann SmartScreen anzeigen. Laden Sie von Latest Release und prüfen Sie jede Datei mit der passenden SHA-256-Datei.

## Hauptfunktionen

- Die Dateiliste unterstützt Mehrfach-Öffnen, Anhängen per Ablegen, ausdrückliches Sortieren und Strg/Umschalt-Auswahl; Doppelklick wechselt mit gemeinsamen Parametern.
- Sie dockt unabhängig auf der Parameterseite, gegenüber oder unter dem Bild an. Eine/mehrere Spalten und verstellbare Spaltenbreiten sind verfügbar; Position und Ansichtsmodus bleiben gespeichert, Einträge werden beim Beenden gelöscht.
- Liest RAW8, RAW9–RAW16 in 16-Bit-Containern sowie MIPI RAW10/12/14.
- Unterstützt Mono, vier Bayer-Muster und vier Quad-CFA-Muster.
- Konfigurierbare aktive Größe, Datei-Header-Offset, Zeilen-/Frame-Stride und Ausrichtung mit Navigation durch mehrere Frames.
- Ansichten für RAW-Intensität, CFA, Remosaic, Demosaic und einzelne R/G/B-Kanäle.
- Der Anzeige-Weißabgleich bietet manuelle R/B-Verstärkung, einen neutralen Messpunkt und eine einmalige ROI-/Ganzbildschätzung. Die Werte bleiben über Datei-, Frame- und Formatwechsel erhalten; PNG enthält den Effekt, DN, Statistik und Datenexport bleiben unverändert (Entwicklungsstand, noch nicht veröffentlicht). Die Anzeige behält 16-Bit-DN bis zur finalen Ausgabe und schafft gemeinsame Helligkeitsreserve für die Verstärkung; das Bild kann dunkler werden, EV regelt die Helligkeit.
- Der Gesamtversatz addiert und begrenzt ganzzahlige DN vor der Vorschau-Rekonstruktion und kann einen gemeinsamen Schwarzpegel abziehen. Ein Eingabefeld; 0 hebt den Versatz auf. Statistik und RAW/RGB48-Export verwenden stets Quelldaten (Entwicklungsstand, noch nicht veröffentlicht).
- Parameter sind in Bildverarbeitung und Bilddarstellung gegliedert. Fokussierte Zahlenfelder unterstützen das vertikale Mausrad ohne Zusatztaste gemäß Schrittweite und Grenzen (Entwicklungsstand, noch nicht veröffentlicht).
- Hierarchisches Kachel-Rendering, LOD und GPU-Kachelcache für große Bilder.
- Zoom, Verschieben, Pixelprüfung, Erkennung des ursprünglichen CFA-Kanals und DN-Anzeige.
- Zwölf Oberflächenthemen und sieben Sprachen, zur Laufzeit wechselbar. Der Entwicklungsstand ergänzt Windows Vista Aero Hell/Dunkel und Windows XP Luna (blaue Standardansicht); noch nicht veröffentlicht.
- Das Entwicklungshandbuch umfasst 20 Artikel in sieben Sprachen mit eigenen Kapiteln zu Pipeline, Gesamtversatz, Anzeigefenster/Normierung, Weißabgleich und Belichtung. Vorschau, Originalstatistik und Datenexport bleiben klar getrennt (noch nicht veröffentlicht).

## Formate und Anzeige

| Kategorie | Aktuelle Unterstützung |
| --- | --- |
| Speicherung | Unpacked 8, Unpacked 16, MIPI RAW10, MIPI RAW12, MIPI RAW14 |
| Bittiefe | RAW8–RAW16; bei MIPI wird sie durch den Speichermodus bestimmt |
| CFA | Mono, RGGB, BGGR, GBRG, GRBG und die vier entsprechenden Quad-CFA-Muster |
| Byte-Layout | Little/Big Endian, gültige LSB/MSB-Bits, Header-Offset, Zeilen-/Frame-Stride und Ausrichtung |
| Verarbeitung | Quad-CFA-Neuanordnung, bilineare Rekonstruktion gleicher Farben, bilineares Demosaic |
| Prüfung | Navigation durch mehrere Frames, Zoom/Verschieben, Pixelraster, Koordinaten, CFA-Kanal und DN |

Die Anzeige toleriert nach Möglichkeit abgeschnittene oder unvollständige Eingaben und meldet Diagnosen ausdrücklich. Der Export prüft streng, um unvollständige oder mehrdeutige Ausgaben zu vermeiden.

## Export und Aufnahme

- Konvertiert und exportiert ursprüngliche CFA-Daten einschließlich Zuschnitt, Entfernung von padding, packed/unpacked- und Byte-Reihenfolge-Konvertierung.
- Exportiert den aktuellen Frame als Remosaic-Bayer- oder RGB48-Interleaved-Daten.
- Speichert das Canvas-Fenster oder die vollständige Vorschau als PNG oder kopiert sie in die Zwischenablage.

## Befehlszeile und KI-Aufrufe

Terminal, Skript oder KI-Werkzeug können RAW-Datei, Maße, Format, Bittiefe, CFA und erste Ansicht vorgeben. Jeder Aufruf öffnet ein unabhängiges Fenster. Ersetzen Sie EXE-Namen und Eingabepfad durch die tatsächlich verteilten Dateien.

Mehrere Dateipfade mit gemeinsamen Parametern erstellen eine Liste und öffnen die erste Datei. `--check` prüft alle Eingaben der Reihe nach.

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

Im Infofenster lassen sich Updates manuell prüfen; automatische Prüfungen gibt es nicht. Bestätigte Versionen lädt der Nutzer im Browser herunter.

Remosaic ist nur auf einem vollständigen, unter der Permutation abgeschlossenen Bereich ohne Zuschnitt oder verlustbehaftete Bittiefenabbildung umkehrbar; es stellt nicht jedes Quellbyte wieder her. Grenzen und Exportregeln stehen im eingebetteten Handbuch und in der [CLI-Referenz](docs/CLI.md).

Mit `--check` werden Parameter, Dateizugriff und Layout ohne Fenster geprüft. Hilfe und Rückmeldungen sind stets auf verständlichem Englisch für Menschen und KI; eine erfolgreiche Prüfung bestätigt kein abgeschlossenes Rendering.

`--skill` gibt die vollständige englische SKILL.md aus der EXE aus und endet. Es installiert keinen Skill und ändert keine KI-Konfiguration. CLI-Startwerte werden nicht automatisch gespeichert; spätere Benutzeraktionen folgen den normalen GUI-Speicherregeln.

Parameter und Rückgabecodes stehen in der [CLI-Anleitung](docs/CLI.md), Hinweise für KI-Aufrufe im [Skill-Quelltext](skill/eraw-viewer/SKILL.md).

## Plattform und Technik

eRAW zielt derzeit vorrangig auf Windows und wird mit Tauri 2 erstellt:

- Frontend: TypeScript, WebGL2, Canvas 2D, natives HTML/CSS
- Backend: Rust, schreibgeschütztes Memory Mapping, binäres Tauri IPC
- Laufzeitabhängigkeit: Windows WebView2 Runtime

## Aus dem Quellcode starten

Erforderlich sind Node.js, stabiles Rust (mindestens 1.94), Windows WebView2 und die von Tauri 2 benötigten Systemabhängigkeiten.

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Prüfung, Tests und Build

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` verwendet die Tauri CLI und erzeugt eine Windows-Release-EXE mit eingebetteten Frontend-Ressourcen. Ersetzen Sie diesen Befehl nicht durch ein bloßes `cargo build --release`, da dadurch Frontend-Build und Ressourceneinbettung entfallen.

## Technische Dokumentation

Im [Index der technischen Dokumentation](docs/README.md) finden Sie Produktentscheidungen, Architektur, RAW-Semantik, Rendering, Tests und den Entwicklungsablauf.

## Aktueller Umfang

- eRAW dient der Diagnose roher Sensordaten; Fotoverbesserungen wie Rauschreduzierung, Schärfung, Farbkalibrierung des Sensors oder Reparatur defekter Pixel werden nicht durchgeführt.
- Demosaic verwendet derzeit einen bilinearen Algorithmus.
- Rechteckige ROI-Auswahl, Koordinateneingabe und Bereichsstatistiken über rohe L0-CFA-DN werden unterstützt. Ein ausgewählter ROI zeigt themengerechte Koordinaten und Abmessungen rechts oben in der Vorschau; ohne Auswahl bleibt der Hinweis verborgen (Entwicklungsstand, noch nicht veröffentlicht). Maus-ROI und Auswahlrahmen funktionieren in allen verfügbaren Anzeigemodi, einschließlich Demosaic, R/G/B und Remosaic. Ein Moduswechsel behält ROI und Auswahlzustand bei. Die Koordinaten beziehen sich auf das Quellbild; die Statistik liest weiterhin rohe L0-CFA-DN.
- Es gibt keinen allgemeinen Stapelverarbeitungsablauf.

## Wartung und Beiträge

Das Projekt priorisiert Stabilität, Fehlerbehebungen und die Vollständigkeit bestehender Abläufe. Reproduzierbare Fehler, Kompatibilität, Dokumentation, Tests und klar begrenzte Optimierungen ohne Änderung der bestehenden Semantik sind willkommen. Funktionen, die Architektur, Verarbeitung oder Nutzerverhalten wesentlich verändern, haben in der Regel keine Priorität; zunächst sollten Problemgrenze und langfristiger Wartungsaufwand erläutert werden.

Umfang und Ablauf beschreibt [CONTRIBUTING.md](CONTRIBUTING.md); Sicherheitslücken werden gemäß [SECURITY.md](SECURITY.md) gemeldet.

## Lizenz

eRAW wird unter der [GNU General Public License v3.0 or later](LICENSE) veröffentlicht.

## Linux-Unterstützung

Das erste Linux-Ziel ist Ubuntu 24.04 LTS x64 (GNOME), mit DEB und AppImage sowie einer eigenen `.sha256`-Datei für jedes Paket. Nach der DEB-Installation verwenden Sie `eraw`; das AppImage benötigt Ausführungsrechte. Hinweise zu Build, Installation, WSL/automatisierten Tests und den Grenzen der nativen Desktop-Prüfung stehen im [Linux-Leitfaden](docs/LINUX.md).

Linux verwendet Systemschriften für Oberfläche und Handbuch. Bei fehlenden Zeichen auf Minimalsystemen oder mit AppImage installieren Sie `fonts-dejavu-core fonts-noto-cjk fonts-texgyre-math`; das lokale, noch unveröffentlichte DEB deklariert diese Abhängigkeiten.
