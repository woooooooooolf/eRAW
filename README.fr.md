<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="Icône eRAW">
</p>

<h1 align="center">eRAW</h1>

<p align="center">Visionneuse, outil de diagnostic et convertisseur d’images RAW pour la mise au point de SoC et de capteurs d’image.</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="Licence"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · Français · <a href="README.de.md">Deutsch</a>
</p>

## Captures d’écran

![Fenêtre principale d’eRAW en français](docs/images/readme-main-fr.png)


## Téléchargement

Téléchargez l’application Windows x64 ou Ubuntu 24.04 x64 et consultez les notes sur [GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest).

Les versions proposent un EXE Windows autonome et des DEB/AppImage Linux, chacun accompagné de son `.sha256`, sans archive supplémentaire. Les fichiers historiques restent inchangés. L’EXE n’est pas signé Authenticode ; SmartScreen peut apparaître. Téléchargez depuis Latest Release et vérifiez chaque fichier avec son SHA-256 correspondant.

## Fonctionnalités principales

- La liste accepte l’ouverture multiple, l’ajout par dépôt, le tri explicite et la sélection Ctrl/Maj ; un double clic change de fichier avec les mêmes paramètres.
- Elle s’ancre indépendamment du côté des paramètres, en face ou sous l’image. Une/plusieurs colonnes et des largeurs réglables sont proposées ; position et mode sont mémorisés, les entrées sont effacées à la fermeture.
- Lecture de RAW8, de RAW9–RAW16 dans des conteneurs 16 bits et de MIPI RAW10/12/14.
- Prise en charge de Mono, de quatre motifs Bayer et de quatre motifs Quad CFA.
- Taille active, décalage d’en-tête, stride et alignement des lignes/trames configurables, avec navigation multiframe.
- Affichages de l’intensité RAW, du CFA, du Remosaic, du Demosaic et des canaux R/G/B individuels.
- La balance des blancs d’affichage propose des gains R/B manuels, un échantillon neutre et une estimation ponctuelle du ROI ou de l’image entière. Les gains persistent entre fichiers, images et formats ; les PNG incluent l’effet, tandis que DN, statistiques et données exportées restent inchangés (source de développement, non publiée). L’affichage conserve les DN sur 16 bits jusqu’à la sortie finale et réserve une marge commune aux gains ; l’image peut s’assombrir et EV permet de régler la luminosité.
- Le décalage global ajoute et limite des DN entiers avant la reconstruction de l’aperçu, pour soustraire un niveau noir commun. Un seul champ ; 0 annule. Statistiques et exports RAW/RGB48 utilisent toujours les données d’origine (développement, non publié).
- Les paramètres séparent traitement et présentation. Les champs numériques ayant le focus prennent en charge la molette verticale sans modificateur selon leur pas et leurs limites (développement, non publié).
- Rendu hiérarchique par tuiles, LOD et cache de tuiles GPU pour les grandes images.
- Zoom, déplacement, inspection des pixels, identification du canal CFA d’origine et lecture du DN.
- Douze thèmes d’interface et sept langues, commutables à tout moment. Le code de développement ajoute Windows Vista Aero clair/sombre et Windows XP Luna (apparence bleue par défaut) ; pas encore publié.
- Le manuel de développement comporte 20 articles en sept langues : pipeline, décalage global, fenêtre/normalisation, balance et exposition ont leurs propres chapitres. Il sépare aperçu, statistiques originales et exports de données (pas encore publié).

## Formats et affichage

| Catégorie | Prise en charge actuelle |
| --- | --- |
| Stockage | Unpacked 8, Unpacked 16, MIPI RAW10, MIPI RAW12, MIPI RAW14 |
| Profondeur | RAW8–RAW16 ; en MIPI, elle est déterminée par le mode de stockage |
| CFA | Mono, RGGB, BGGR, GBRG, GRBG et les quatre motifs Quad CFA correspondants |
| Disposition des octets | Little/Big Endian, bits valides LSB/MSB, décalage d’en-tête, stride et alignement des lignes/trames |
| Traitement | Réorganisation Quad CFA, reconstruction bilinéaire de même couleur, Demosaic bilinéaire |
| Inspection | Navigation multiframe, zoom/déplacement, grille de pixels, coordonnées, canal CFA et DN |

L’affichage tolère autant que possible les données tronquées ou incomplètes et présente des diagnostics explicites. L’export applique une validation stricte afin d’éviter les sorties incomplètes ou ambiguës.

## Export et capture

- Conversion et export des données CFA d’origine, avec recadrage, suppression du padding, conversion packed/unpacked et ordre des octets.
- Export de la trame courante en données Remosaic Bayer ou RGB48 Interleaved.
- Enregistrement de la fenêtre du canevas ou de l’aperçu complet en PNG, ou copie dans le presse-papiers.

## Ligne de commande et appels IA

Un terminal, script ou outil IA peut fournir fichier RAW, dimensions, format, profondeur, CFA et vue initiale. Chaque appel ouvre une fenêtre indépendante. Remplacez le nom de l’EXE et le chemin d’entrée par les fichiers réellement distribués.

Indiquez plusieurs chemins avec des paramètres communs pour créer une liste et ouvrir le premier fichier. `--check` les vérifie tous dans l’ordre.

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

À propos permet une vérification manuelle des mises à jour, sans contrôle automatique. Le téléchargement confirmé est effectué par l’utilisateur dans son navigateur.

Remosaic est réversible uniquement sur un domaine complet fermé par la permutation, sans recadrage ni conversion de profondeur avec perte ; il ne restaure pas tous les octets source. Consultez le manuel intégré et la [référence CLI](docs/CLI.md) pour les limites et les exports.

Ajoutez `--check` pour vérifier paramètres, accès au fichier et disposition sans fenêtre. L’aide et les retours sont toujours en anglais lisible pour les personnes et les IA ; une vérification réussie ne confirme pas un rendu terminé.

`--skill` imprime le SKILL.md anglais complet intégré dans l’EXE puis quitte. Il n’installe aucun skill et ne modifie aucune configuration IA. Les valeurs CLI initiales ne sont pas enregistrées automatiquement ; les actions suivantes respectent les règles normales de la GUI.

Consultez le [guide CLI](docs/CLI.md) pour les paramètres et codes de sortie, et le [skill source](skill/eraw-viewer/SKILL.md) pour les appels IA.

## Plateforme et technologies

eRAW cible actuellement Windows en priorité et repose sur Tauri 2 :

- Frontend : TypeScript, WebGL2, Canvas 2D, HTML/CSS natifs
- Backend : Rust, mappage mémoire en lecture seule, IPC Tauri binaire
- Dépendance d’exécution : Windows WebView2 Runtime

## Exécution depuis les sources

Node.js, Rust stable (minimum 1.94), Windows WebView2 et les dépendances système requises par Tauri 2 sont nécessaires.

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Vérification, tests et compilation

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` utilise la CLI Tauri pour produire un EXE Release Windows contenant les ressources du frontend. Ne le remplacez pas par un simple `cargo build --release`, qui ignore la compilation du frontend et l’intégration des ressources.

## Documentation technique

Consultez l’[index de la documentation technique](docs/README.md) pour les décisions produit, l’architecture, la sémantique RAW, le rendu, les tests et le processus de développement.

## Périmètre actuel

- eRAW sert au diagnostic des données brutes du capteur ; il n’effectue pas d’amélioration photographique telle que la réduction du bruit, l’accentuation, l’étalonnage colorimétrique du capteur ou la réparation des pixels défectueux.
- Le Demosaic utilise actuellement un algorithme bilinéaire.
- La sélection d’un ROI rectangulaire, la saisie de coordonnées et les statistiques de région sur les DN CFA RAW L0 sont prises en charge. Le ROI sélectionné affiche ses coordonnées et dimensions adaptées au thème en haut à droite de l’aperçu ; sans sélection, l’indication est masquée (source en développement, non publié). La sélection du ROI à la souris et sa bordure fonctionnent dans tous les modes disponibles, dont Demosaic, R/G/B et Remosaic. Changer de mode conserve le ROI et l’état de sélection. Les coordonnées restent celles de l’image source et les statistiques lisent les DN CFA bruts L0.
- Aucun traitement par lots générique n’est proposé.

## Maintenance et contributions

Le projet privilégie actuellement la stabilité, la correction des défauts et la complétude des flux existants. Les défauts reproductibles, la compatibilité, la documentation, les tests et les optimisations limitées qui préservent la sémantique actuelle sont bienvenus. Les fonctions modifiant sensiblement l’architecture, le traitement ou le comportement utilisateur ne sont généralement pas prioritaires ; leur nécessité, leur périmètre et leur coût de maintenance à long terme doivent d’abord être expliqués.

Consultez [CONTRIBUTING.md](CONTRIBUTING.md) pour le périmètre et le processus, et [SECURITY.md](SECURITY.md) pour signaler une vulnérabilité.

## Licence

eRAW est distribué sous la [GNU General Public License v3.0 or later](LICENSE).

## Prise en charge de Linux

La première cible Linux est Ubuntu 24.04 LTS x64 (GNOME), avec DEB et AppImage et un fichier `.sha256` pour chacun. Après installation du DEB, utilisez `eraw` ; accordez le droit d’exécution à l’AppImage. Consultez le [guide Linux](docs/LINUX.md) pour la compilation, l’installation, les tests WSL/automatisés et les limites de validation du bureau natif.

Linux utilise les polices système pour l’interface et le manuel. Si des caractères manquent sur un système minimal ou avec AppImage, installez `fonts-dejavu-core fonts-noto-cjk fonts-texgyre-math` ; le DEB local non publié déclare ces dépendances.
