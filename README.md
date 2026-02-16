# PDF Viewer

Tauri + Vanilla JavaScriptで作成した軽量PDFビューアです。

## 機能

- PDFファイルの表示（1ページずつ）
- キーボードショートカット対応
  - `→` 次のページ
  - `←` 前のページ  
  - `+` / `=` ズームイン (1%ずつ)
  - `-` ズームアウト (1%ずつ)
  - `0` 高さに合わせる
- ズーム機能 (10%〜500%)
- シンプルで高速

## セットアップ

### 前提条件

- Node.js (v16以上)
- Rust (最新版)
- Tauri CLI

### インストール

```bash
# 依存関係のインストール
npm install

# Tauri CLIのインストール(グローバル)
npm install -g @tauri-apps/cli

# または、プロジェクト内で
npm install --save-dev @tauri-apps/cli

# ライブラリのダウンロード（必須）
npm run setup
```

### Pdfiumライブラリの準備

上記 `npm run setup` コマンドを実行することで、`src-tauri` ディレクトリに適切なライブラリファイル（macOSなら `libpdfium.dylib`）がダウンロードされます。

**注意:** これらのファイルはGit管理外 (`.gitignore`) となっています。新しい環境でcloneした際は必ず `npm run setup` を実行してください。

macOS/Linuxの場合:
```bash
# システムライブラリとして自動検出されます
```

## 開発

```bash
# 開発サーバー起動
npm run dev

# または
cargo tauri dev
```

## ビルド

```bash
# プロダクションビルド
npm run build

# または
cargo tauri build
```

ビルド成果物は `src-tauri/target/release/` に生成されます。

## プロジェクト構成

```
pdf-viewer/
├── src-tauri/           # Rustバックエンド
│   ├── src/
│   │   └── main.rs     # メインロジック
│   ├── Cargo.toml
│   └── tauri.conf.json
├── index.html          # フロントエンド
├── style.css
├── main.js
└── package.json
```

## 技術スタック

- **Tauri**: デスクトップアプリフレームワーク
- **Rust**: バックエンド処理
- **pdfium-render**: PDF処理ライブラリ
- **Vanilla JavaScript**: フロントエンド
- **Canvas API**: PDF描画

## ライセンス

MIT

## トラブルシューティング

### Pdfiumが見つからない場合

```bash
# 環境変数でパスを指定
export PDFIUM_DYNAMIC_LIB_PATH=/path/to/pdfium
```

### ビルドエラーが出る場合

```bash
# Rustツールチェーンの更新
rustup update

# 依存関係の再インストール
cargo clean
cargo build
```
