# CLEAN HANDS — 作業の前に読む

- 手順と仕様の正本の一覧：[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- 実装の状態：[ROADMAP.md](ROADMAP.md)（I / P / A / D）
- 操作の一覧：[docs/controls.md](docs/controls.md)（正本は `app/src/controls.ts`）
- HITMAN との食い違い：[docs/HITMAN-ALIGNMENT.md](docs/HITMAN-ALIGNMENT.md)（決め方）と [docs/hitman-decisions.md](docs/hitman-decisions.md)（台帳。正本は `app/src/data/hitman-decisions.json`）
- 持ち物の一覧：[docs/items.md](docs/items.md)（正本はモデル・持ち方・武器・各地図の表。`app/scripts/spec-items.ts` がまとめる）
- モデルの台帳：[docs/ASSETS.md](docs/ASSETS.md)（`assets/` から作る。**モデルを作る前に、同じ物がないかここで探す**）

## 決まり

- 返事は日本語で、短く分かりやすく書く。
- 頼まれた所だけを変える。
- HITMAN に合わせるのは、仕組み・配置・情報の見せ方だけ。色・文字・名前・モデルは CLEAN HANDS のもの。
- 画面（UI）は UI ラボで仕上げてからゲームに入れる。ゲームの画面は、利用者がよいと言うまで変えない。
- UI ラボは保留（2026-12-01）。いずれ HITMAN の UI を再現するので、それまで UI ラボもゲームの画面も変えない。画面に出す物は仕組みとデータまで作る。
- モバイルは iPad 第9世代の横持ち（1080×810）が対象。
- 確認用のサーバー（8796 / 8797 / 8798）は止めない。
- 履歴は git で取る（2026-11-07 から）。区切りのよい所でコミットし、非公開の GitHub `stupidsavacan/clean-hands-dev` に送る。`stupidsavacan/clean-hands` は 11/3 の配布用なので触らない。
- 作り直せるページ（index.html、club-prototype.html など8枚）は git に入れない。取り出した後は `npm run build:all` で作る。
- 歩くゴーストの長い試験は最小限にする（`npm run test:fast` はそれを除く）。
- ホテル（`app/src/main.ts`）と夜会（`app/src/party/`）は凍結（2026-12-01）。遊べる状態でビルドは残すが、直さない・新しい仕組みを入れない。新しい仕組みは共通エンジン（`app/src/engine/`）と、それで動く舞台（クラブ・テスト用ステージ・これからの舞台）にだけ入れる。
- HITMAN との差分の台帳と ROADMAP2 の残り項目は保留（2026-12-01）。新しく追うのは、次の舞台を作る・遊ぶのに要る時だけ。要ったら ROADMAP2 の先頭「いま追うもの」に移す。
- 舞台の予定とチャンスはデータで書く（ルーティン・台本データ。[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)「舞台の予定と台本」）。舞台ごとの TypeScript は見た目の飾りだけにする。

## 仕上げの確かめ

1. `npm run spec`（仕様のページ・型・試験・シナリオの検査）
2. `npm run build:all`
3. 変えた画面をブラウザで確かめる
