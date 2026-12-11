<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="eRAW アイコン">
</p>

<h1 align="center">eRAW</h1>

<p align="center">SoC およびイメージセンサーの立ち上げに向けた RAW 画像ビューアー、診断、形式変換ツール。</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="ライセンス"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · 日本語 · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

## スクリーンショット

![eRAW 日本語メイン画面](docs/images/readme-main-ja.png)


## ダウンロード

[GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest) から Windows x64 または Ubuntu 24.04 x64 向けアプリを取得し、リリースノートを確認してください。

Windows は単体 EXE、Linux は DEB/AppImage と、それぞれ同名の `.sha256` を提供し、外側のアーカイブは付けません。過去の資産は変更しません。EXE は Authenticode 未署名のため SmartScreen が表示される場合があります。Latest Release から取得し、対応する SHA-256 ファイルで検証してください。

## 主な機能

- ファイル一覧は複数選択で開く、ドロップ追加、明示的な並べ替え、Ctrl/Shift 選択に対応し、ダブルクリックで共通パラメーターのまま切り替えます。
- パラメーターと同じ側・反対側・画像領域の下に独立配置でき、単一列/複数列と列幅調整を使えます。位置と表示形式は保存し、項目は終了時に破棄します。
- RAW8、16-bit コンテナの RAW9–RAW16、および MIPI RAW10/12/14 に対応。
- Mono、4 種類の Bayer 配列、4 種類の Quad CFA 配列に対応。
- 有効サイズ、ファイルヘッダーオフセット、行/フレームのストライドとアラインメントを設定でき、複数フレームを閲覧可能。
- RAW 強度、CFA、Remosaic、Demosaic、R/G/B 単一チャンネル表示。
- 表示ホワイトバランスは R/B の手動ゲイン、中性領域の指定、ROI／全フレームの単発推定に対応します。ファイル・フレーム・形式変更後もゲインを保持し、PNG に反映します。DN・統計・データ出力は変わりません（開発ソースのみ、未リリース）。 表示は最終出力まで 16-bit DN を保持し、ホワイトバランスのゲインに共通の明るさの余裕を確保します。暗くなる場合は EV で調整できます。
- 全体オフセットはプレビュー再構成前に整数 DN を加算・制限し、共通黒レベルの減算に使えます。入力欄は一つで、0 入力で解除します。統計と RAW/RGB48 出力は常に元データを使用します（開発ソースのみ、未リリース）。
- パラメーターを画像処理と画面表示に整理し、フォーカスした数値欄内で通常の縦ホイールによる刻み変更と上下限を正式にサポートします（開発ソースのみ、未リリース）。
- 階層タイル、LOD、GPU タイルキャッシュによる大画像の表示。
- ズーム、パン、ピクセル位置、元の CFA チャンネル、DN 値の確認。
- 実行中に切り替え可能な 12 種類の UI テーマと 7 言語。開発ソースに Windows Vista Aero ライト／ダークと Windows XP Luna（既定の青い外観）を追加しました。未公開です。
- 開発版の 7 言語マニュアルを処理順の 20 記事に整理し、pipeline 概要、全体オフセット、表示範囲/正規化、ホワイトバランス、露出の独立記事を追加しました。プレビュー、元の統計、データ出力を区別します（未公開）。

## 形式と表示

| 項目 | 現在の対応範囲 |
| --- | --- |
| ストレージ | Unpacked 8、Unpacked 16、MIPI RAW10、MIPI RAW12、MIPI RAW14 |
| ビット深度 | RAW8–RAW16。MIPI のビット深度はストレージ形式で決定 |
| CFA | Mono、RGGB、BGGR、GBRG、GRBG、および対応する 4 種類の Quad CFA |
| バイト配置 | Little/Big Endian、LSB/MSB 有効ビット、ヘッダーオフセット、行/フレームのストライドとアラインメント |
| 画像処理 | Quad CFA の再配列、同色双線形再構成、双線形 Demosaic |
| 検査 | 複数フレーム移動、ズーム/パン、ピクセルグリッド、座標、CFA チャンネル、DN |

表示処理は、可能な範囲で切り詰められたデータや不完全な入力を許容し、診断情報を明示します。エクスポート処理は厳密に検証し、不完全または曖昧な出力を防ぎます。

## エクスポートとキャプチャ

- クロップ、padding 除去、packed/unpacked 変換、バイト順変換を含む元の CFA データの変換とエクスポート。
- 現在のフレームを Remosaic Bayer または RGB48 Interleaved データとしてエクスポート。
- キャンバスウィンドウまたは完全なプレビューを PNG に保存、もしくはクリップボードへコピー。

## コマンドラインと AI 連携

端末、スクリプト、AI から RAW ファイル、寸法、格納形式、ビット深度、CFA、初期表示を指定できます。呼び出しごとに独立ウィンドウを開きます。以下の EXE 名と入力パスは実際の配布ファイルに置き換えてください。

複数のファイルパスと共通パラメーターを指定すると一覧を作成し、先頭を開きます。`--check` は順番に全件を検査します。

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

バージョン情報から手動で更新を確認でき、自動確認はしません。新しい版は利用者がブラウザーで取得します。

Remosaic が可逆なのは置換に閉じた完全な領域で、切り出しや損失のあるビット深度変換がない場合だけであり、元の全バイトの復元ではありません。境界と出力規則は内蔵マニュアルと [CLI 説明](docs/CLI.md)を参照してください。

`--check` を加えると、画面を開かずに引数、ファイルアクセス、配置を確認します。ヘルプと結果は人間と AI の修正に適した英語です。事前確認成功は描画完了を意味しません。

`--skill` は EXE に埋め込まれた英語の SKILL.md 全文を出力して終了します。skill のインストールや AI 設定の変更はしません。CLI 初期値は自動保存されず、以降の操作は通常の GUI 保存設定に従います。

パラメーターと終了コードは [CLI ガイド](docs/CLI.md)、AI 呼び出し手順は [skill ソース](skill/eraw-viewer/SKILL.md)をご覧ください。

## プラットフォームと技術スタック

eRAW は現在 Windows を主要ターゲットとし、Tauri 2 で構築されています。

- フロントエンド：TypeScript、WebGL2、Canvas 2D、ネイティブ HTML/CSS
- バックエンド：Rust、読み取り専用メモリマッピング、バイナリ Tauri IPC
- 実行時依存：Windows WebView2 Runtime

## ソースから実行

Node.js、安定版 Rust（最低 1.94）、Windows WebView2、および Tauri 2 が必要とするシステムビルド依存関係を準備してください。

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## 検査、テスト、ビルド

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` は Tauri CLI を使用し、フロントエンド資産を組み込んだ Windows Release EXE を生成します。単独の `cargo build --release` ではフロントエンドのビルドと資産の埋め込みが行われないため、公開用コマンドの代わりには使用しないでください。

## 技術文書

製品上の判断、システム構成、RAW の意味論、レンダリング、テスト、開発フローについては、[技術文書の索引](docs/README.md)を参照してください。

## 現在の範囲

- eRAW はセンサーの生データを診断するツールです。ノイズ除去、シャープ化、センサーの色較正、欠陥画素補正などの写真品質向上は行いません。
- 現在の Demosaic アルゴリズムは双線形です。
- 矩形 ROI の選択、座標入力、および L0 の RAW CFA DN に基づく領域統計を利用できます。 ROI 選択時はプレビュー右上にテーマに合わせた座標とサイズを表示し、未選択時は非表示にします（開発ソース、未公開）。 マウス ROI と選択枠は Demosaic、R/G/B、Remosaic を含む全ての利用可能な表示モードで使用できます。モード変更後も選択範囲と選択状態を保持します。座標は元画像を基準とし、統計は L0 の元 CFA DN を読みます。
- 汎用的なバッチ処理フローはありません。

## メンテナンスと貢献

現在は安定性、不具合修正、既存ワークフローの完成度を優先しています。再現可能な不具合、互換性、文書・テストの改善、既存の意味を変えない限定的な最適化を歓迎します。アーキテクチャ、処理フロー、利用者の操作を大きく変える新機能は通常優先しません。必要な場合は、まず問題の範囲と長期的な保守コストを説明してください。

範囲と手順は [CONTRIBUTING.md](CONTRIBUTING.md)、脆弱性の報告は [SECURITY.md](SECURITY.md) を参照してください。

## ライセンス

eRAW は [GNU General Public License v3.0 or later](LICENSE) の下で公開されています。

## Linux サポート

Linux の初期対象は Ubuntu 24.04 LTS x64（GNOME）です。DEB と AppImage、および各ファイルの `.sha256` を提供します。DEB のインストール後は `eraw` を使用し、AppImage には実行権限を付与してください。ビルド、インストール、WSL・自動テストとネイティブデスクトップ検証の範囲は [Linux の説明](docs/LINUX.md)を参照してください。

Linux の UI とマニュアルはシステムフォントを使用します。最小構成の環境や AppImage で文字が欠ける場合は `fonts-dejavu-core fonts-noto-cjk fonts-texgyre-math` をインストールしてください。ローカルの未公開 DEB はこれらを依存パッケージとして宣言します。
