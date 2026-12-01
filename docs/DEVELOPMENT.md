# CLEAN HANDS 開発の手引き

2026-11-07 作成。ここに書いた手順で作業すると、仕様の書き漏れは試験で見つかります。

## まず使うコマンド

`app/` で実行します。

| すること | コマンド |
|---|---|
| 型の確かめ | `npm run check` |
| 試験（歩くゴーストの長い試験を除く） | `npm run test:fast` |
| 試験（すべて） | `npm test` |
| 仕様のページを作り直す | `npm run docs` |
| 仕様・型・試験・シナリオの検査をまとめて | `npm run spec` |
| シナリオの検査（予定・台本・チャンス・間に合うか） | `npm run scenario:check`（`-- --map test-stage` で1つ、`-- --json`） |
| 全ページを作り直す | `npm run build:all` |
| 一部だけ作り直す | `npm run build:all -- club ui-lab` |

`build:all` の対象は `hotel`、`party`、`club`、`mobile`、`ai-lab`、`animation-lab`、`item-lab`、`ui-lab`、`map-lab`、`test-stage` です（`scripts/build-all.mjs`）。

## 仕様の正本（どこに書いてあるか）

| 何の仕様 | 正本 | 人が読むページ | 抜けを見つける試験 |
|---|---|---|---|
| キーとタッチのボタン | `app/src/controls.ts` | [controls.md](controls.md) | `tests/controls.test.ts` |
| 持ち物（モデル・持ち方・武器・合法かどうか・置き場所） | 下の「持ち物を足す」の各表 | [items.md](items.md) | `tests/items.test.ts` |
| 持ち込みの装備（銃は1丁まで） | `app/src/loadout.ts` | — | `tests/loadout.test.ts` |
| HITMAN との食い違いと、その決め | `app/src/data/hitman-decisions.json` | [hitman-decisions.md](hitman-decisions.md)（決め方は [HITMAN-ALIGNMENT.md](HITMAN-ALIGNMENT.md)） | `tests/hitman-decisions.test.ts` |
| HITMAN 資料の決まり（194項目の表） | `investigation/material-audit-20261106/sources/08-weapon-models-194.csv` | — | `tests/item-spec.test.ts` |
| 実装の状態（I / P / A / D） | [ROADMAP.md](../ROADMAP.md) | 同じ | `tests/project.test.ts`（書いてあるファイルがあるか） |
| ページと作り方 | `app/*.html`、`app/vite.*.config.ts`、`scripts/build-all.mjs` | — | `tests/project.test.ts` |

`docs/controls.md` と `docs/items.md` はコードから作っています。手で書き換えると試験が失敗します。

## 舞台の予定と台本（2026-12-01）

新しい舞台は、共通エンジン（`app/src/engine/game.ts` の `runGame`）にデータを渡すだけで動かす。舞台ごとのコードは見た目の飾り（`decorate`）だけにする。見本はテスト用ステージ（`app/src/test-stage/main.ts`）。

| 何 | 書く所 | 仕組み |
|---|---|---|
| 人の予定 | `<舞台>-schedule.json`。客のような大勢は `routines`（何をどのくらいの長さで）＋ `actors` に `{"routine": "guest"}`。標的や係員は今までどおり `plan` | `app/src/engine/routines.ts`（種が同じなら毎回同じ予定） |
| チャンス・仕掛け | 台本データ（クラブは `club-stage3.json`）：`points`・`conds`・`heard`・`acts`/`holds`・`scenes`・`display`・`vip` | `app/src/engine/data-script.ts`（書き方はファイルの先頭） |
| チャンスの手順と HUD の文 | `<舞台>-chances.json`（手順は `flag` や `killed` で進む） | `app/src/chances.ts` |

- 場面（scene）は「始まり（毎回の時刻か1回だけ）→ 段階（誰をどこへ・着いたら次へ・止める条件）」。始まりの `lead` 秒前に動き出す。1度に1つの場面だけが動く。場面が終わると、送られた人は自分の予定に戻る。
- 2026-12-01 に足した台本データ：`jobs`（状態が出す仕事と代役の順、`engine/jobs.ts`）、`standIns`（場面の命令の代役）、場面の `delayIf`/`delayBy`（遅れ）、条件 `between`・`heard`・`happened`・`down`・`job`、効果 `unflag`・`crowd`、`evacuation`（避難先、`engine/evacuation.ts`）、`minders` と `vip.waits`・`vip.formation`・`vip.missing`（`engine/escort.ts`）。会話は `if` と `variants` で台本の条件に従う。群衆データは `relay`・`reporters`・`stay`・`glance`・`chatter`・`wander`（`engine/crowd-life.ts`）。
- 長押しの場所は `acts`。使えない理由は `holds.<id>.blocked`（上から順に最初に当てはまる文）、終えた時のことは `holds.<id>.done`。
- 検査：`npm run scenario:check`。予定の抜け・重なり、無い人物・場所・条件、誰も立てないフラグ、誰も話さない手がかり、開始地点から行けない長押しの場所、場面に間に合わない標的を出す。新しい舞台は `app/scripts/scenario-check.ts` の `SCENARIO_MAPS` に足す。
- マップ編集の「予定の表」（T キー）で予定を時間の表で見て直せる。境目をドラッグ、バーをクリックで場所・動作。ルーティンの人は縞模様で、手書きの予定に書き出す・引き直すもできる。保存すると `club-schedule.json` にも書く。Claude からは `window.__mapLab.timeline()`・`scheduleIssues()`・`schedule('moveBoundary', 人物, 行, 秒)` など。

## 凍結した舞台

ホテル（`app/src/main.ts`）と夜会（`app/src/party/main.ts`）は旧エンジンのまま凍結（2026-12-01）。ビルドと試験は残すが、直さない・新しい仕組みを入れない。

## 操作（キー・ボタン）を足す

1. `app/src/controls.ts` に1行足します。E と移動キー以外は、ほかの操作と同じキーにしません。
2. その行の `owner` のファイルでキーを読みます。
3. iPad でも使うなら `touch` を書きます。iPad のボタンはこの表から作られます（`app/src/touch.ts`）。
4. `npm run docs`、`npm run test:fast` の順に実行します。

## 持ち物を足す

1. モデル：`assets/items/source/build_items.py` に足し、`node scripts/embed-items.mjs` を実行します（`app/src/item-data.ts` ができます）。
2. 持ち方：`app/src/hold-pose.ts` の `HOLD_KIND`（small / long / hang）。棒のように持つ物は `GRIP` に `along` と書きます。
3. 武器にするなら `app/src/melee.ts` の `MELEE` に書きます。ポケットに入らない大きい物は `LARGE_ITEMS`、背中に背負う物は `BACK_ITEMS` です。
4. 地図ごとの決まり（合法・違法・隠せるか）を書きます。
   - クラブ：`app/src/data/club-detection.json` の items。
   - ほかの地図：`app/src/data/*detection.json` の items。
5. 置き場所：同じ所の `worldItems`（id・item・x・z・floor）。
6. `npm run docs` と `npm run test:fast` を実行します。`tests/items.test.ts` が、足りない所を名前つきで出します。手が届かない置き場所も見つけます。
7. 見た目は [持ち物ラボ](../item-lab.html) で、手・床・単体を確かめます。

わざと足りないままにする時は、`app/scripts/spec-items.ts` の `ITEM_EXCEPTIONS` に理由と一緒に書きます。足りた時は、試験が「この行を消す」と言います。

## 持ち物に仕掛けを足す（例：刀を背中に、ケースに銃）

- 持ち物の状態は `app/src/detection.ts`（手・背中・ケース・ポケット）にあります。
- 新しい操作が要るなら、先に「操作を足す」の手順でキーを決めます。
- 画面の案内（「K 刀を背中に背負う」など）は `app/src/engine/game.ts` の prompt にあります。

## 動き（モーション）を直す

- ほかの AI に頼む時は [MOTION-REQUEST.md](MOTION-REQUEST.md) のひな形を埋めて渡します。

- 確かめる場所は [アニメーションラボ](../animation-lab.html) です。ゲームと同じ姿勢の関数を使っています。
- 07の拳銃は [構えの微調整](../animation-lab.html#pistol-tune) で、銃の位置を固定して肩・肘などを動かせます。「保存してゲームに反映」を押し、同じブラウザ・同じサーバーからゲームを開き直すと調整を試せます。元に戻すには「標準に戻す」を押して保存します。
- 07の拳銃の構えを写真に合わせて作るときは [構えエディタ](../animation-lab.html#pose-edit) を使います。スライダーと銃の矢印で形を作り、写真を重ねて（濃さ・大きさ・位置・左右反転・差を見る・カメラの画角）合わせます。「データをコピー」の JSON を開発側に渡すと、`app/src/combat-motion.ts` の `AGENT_PISTOL_AIM` と `AGENT_PISTOL_HOLD` に入れます。エディタだけではゲームは変わりません。
- 格闘：`app/src/brawl-motion.ts`。刀：`app/src/katana-motion.ts` と `app/src/katana-pose.ts`。持った時の腕：`app/src/hold-pose.ts`。
- 足を地面に置く、手を相手に向ける処理は `app/src/motion-runtime.ts` です。
- 骨の向き：+X がキャラクターの左。腕と脚の x は曲げ（マイナスが前）。y は縦軸まわり（プラスが左向き）。z はひねり。
- アニメーションラボの「全モーションの自動判定」は、IK前の左右の曲げ角を0〜180°で検査します。ラボにある全クリップは、07と警備モデルの左右の腕を、描画と同じ処理で30 fpsの各コマと終端まで検査します。背後アクションは両方の役、戦闘はラボの全銃モデルで実行します。骨格の破損は不合格とし、ひねりでも反応する肘の曲がる向きや、戦闘で手が目標に届かない箇所はコマ番号付きの「要確認」に表示します。 判定結果の行を押すと、該当モーションのコマが一時停止で表示されます。07の抜銃・収納と単発パンチの個別判定も実行します。 `npm run test:fast` と `npm run spec` でも同じ検査を実行します。

## 開発補助ラボ

- [服装ラボ](../outfit-lab.html) は標準体型の共通リグに Tシャツ・パンツ・上着・アクセサリーを組み合わせ、色と歩行を確認して GLB を書き出します。「既存キャラクターの衣装」では部位の内訳と元モデルを確認できます。衣装台帳は `app/src/labs/outfit-inventory.json`、パーツの再生成は `app/scripts/build-outfit-catalog.py`、単独ビルドは `npm run build:all -- outfit-lab` です。
  - 服装JSONは `version: 1`、`pieces`、`mark` の構成です。`pieces` の部位IDは `TShirt`、`Jeans`、`Jacket`、`Sunglasses`。各部位は `model` と `color` を持ち、上着は `collar` と `long` も指定できます。マークは `text`、`color`、任意の `png`（256 KB以内のPNGのデータURL）です。
  - マークは「服の表面に置く」で正面・背面・袖をクリックして配置します。保存される `mark.placement` は `slot`（`TShirt` または `Jacket`）、バインド姿勢でのローカル座標 `point` と法線 `normal`、メートル単位の `size`、度単位の `angle` です。位置指定なしのレシピでは従来の胸位置を使います。
  - Codexなどからは、ブラウザの `window.__outfitLab` で `listParts()`、`getInventory()`、`findInventory('DJ')`、`getRecipe()` を読めます。`setPart('Jacket', {model:'Bomber', collar:true, long:true})` と `setMark({text:'07'})` は画面に即時反映されます。`setRecipe(json)` は設定を一括で読み込み、`await exportGLB()` は選択した部品とマークを含むバイナリを返します。

- [モーション実験ステージ](../animation-lab.html) の「はしご」は、どの地図のはしご・雨どいにも使う汎用の動き（`app/src/ladder-motion.ts`）を、どの地図のものでもない見本のはしごで再生します。取り付く（下・上）、登る、降りる、上で降りる、下で離れる、通しの8本です。地図のはしごはデータに経路（と、横木が +z 以外を向く時は `facing`）を書くだけで、長さは高さから決まります（`seconds` は書きません）。「窓・縁」は今も地図ごとの経路で再生します。緑の点と線で手足の目標と実位置の距離を表示し、ゲームと同じ経路サンプルとIK処理を呼びます。
- マップ編集（2026-11-10 作り直し）：http://127.0.0.1:8795/map-lab 。上から見た図をマウスで編集します。
  - 左の道具で部屋・壁・家具・扉・階段・台はドラッグで描き、NPC・予定の場所・隠れ場所・出口・設備・はしごはクリックで置きます。
  - 「選ぶ・動かす」で、項目をドラッグして動かす、四角の角や辺で大きさを変える、丸（巡回の点・はしごの点）を動かす。右の欄で数値や名前を直します。
  - 戻す・進む（Ctrl+Z / Ctrl+Y）、複製（Ctrl+D）、削除（Delete）、矢印で0.1m（Shiftで1m）。右ドラッグかSpace+ドラッグで移動、ホイールで拡大。
  - 「経路と視線を調べる」（R）で2点をクリックすると、ゲームと同じ衝突・歩ける所で、歩いて行けるか・何mか・目の高さで見えるかを出します。
  - 「問題」には、壁に重なって立てない巡回点・予定の場所、開始地点から行けない所、重複した id、無い場所を使う予定などが出ます。押すとその場所へ移ります。
  - ゲームと地図ラボが使う正本は `app/src/data` のクラブ用 JSON です。旧生成スクリプト `python investigation/build-club-source.py` は差分の有無を表示します。`--output-dir` にまだ存在しないディレクトリを指定すると、比較用の候補を出力できます。
  - 「新しい地図（白紙）」は書き出し（JSON）だけです。
- Claude から使う時：ページでは `window.__mapLab` に、画面と同じ操作があります（`list` `find` `get` `select` `add` `set` `move` `remove` `undo` `redo` `check` `route` `floor` `layers` `save` `picture`）。ブラウザなしでは `npm run map:check`（問題の一覧。`-- --json` でJSON、`-- --route 22,2,0 36,30,1` で2点の経路と視線）。中身は `app/src/map-editor/`（`core.ts` 編集と経路、`checks.ts` 検査）で、ページ・コマンド・試験（`tests/map-editor.test.ts`）が同じものを使います。
- [AI実験ステージ](../ai-lab.html) は、クラブの通常予定、F8の記録JSONの判断・経路・中断と復帰、性能サンプルの比較を表示します。ミッションチャンスは条件を編集し、読み込んだ記録のイベントで判定できます。記録は再生入力を含むリプレイ形式ではありません。

## 地図を新しく作る

1. 地図のデータを `app/src/data/` に置きます（地図・決まり・作戦・予定・会話など。クラブの `club-*.json` が見本です）。
2. 入口の `app/src/<地図>/main.ts`、ページの `app/<地図>.html`、`app/vite.<地図>.config.ts`、まとめ用の `scripts/standalone-<地図>.mjs` を作ります。
3. `scripts/build-all.mjs` の `TARGETS` に1行足します。
4. `app/scripts/spec-items.ts` の `MAPS` に1行足します。これで、その地図の持ち物と置き場所も試験の対象になります。
5. `npm run spec` を実行します。

見本は検証ステージ（`app/src/test-stage/main.ts`、http://127.0.0.1:8795/test-stage ）です。クラブにない人物・部屋・はしご・安全な部屋を、クラブのコードを写さずに動かしています（2026-11-10、Issue #1）。
- 地図：`<地図>-layout.json` を書けば、`node --experimental-strip-types scripts/build-map.ts <地図>`（またはページの中で `buildGameMap`）でゲーム用の地図になります。マップ編集（8795/map-lab）で描いてもよいです。
- はしご・雨どい・窓をNPCに使わせる時は、その経路の `users` にNPCの id を書きます（`engine/schedule.ts`）。
- 家具の見た目は `prefab`（safe・bookshelf・cabinet・locker・none）か id の頭（shelf-・car- など）で決まります。隠れ場所と設備は自分で描きます。
- 共通の部品（`app/src/engine/`）：一時的な指示と予定への復帰 `errands.ts`、要人警護 `vip.ts`、E長押しの操作 `hold-actions.ts`、標的が倒れた時の人だかりと npc.killed `target-watch.ts`、暗い区画の視界 `lighting.ts`。地図のスクリプト（`createScript`）は、使う物だけを書けば残りは `engine/script.ts` が補います。
- 画面の文言：下の案内は `text.hint`、出口の文は地図の `exits` から作ります。練習ボタンは `training` を渡した地図だけに出ます。

## 持ち込み・初期装備を HITMAN に合わせる時

- 決まりは `app/src/loadout.ts` に足します（例：ブリーフケースを持ち込みに置く、開始地点ごとの装備）。今は「銃は1丁まで」「持ち込みは、その1丁を置く場所」です。
- 画面は UI ラボの作戦準備（`app/src/menus.ts`）で作ります。

## UI（画面）を変える時

- ゲームの画面は、仕上がるまで変えません。新しい画面は [UI ラボ](../ui-lab.html) で作ります。
- UI ラボには、作戦準備・一時停止・結果・ゲーム中の HUD（持ち物の列つき）があります。PC（1280×720）と iPad 横（1080×810）の大きさで、自動判定ができます。
- ゲームに入れる条件：ラボの自動判定がすべて通ること。見た目を確かめて、利用者がよいと言うこと。
- 入れる時に使う部品：`app/src/menus.ts`、`app/src/menus.css`、`app/src/hud-hitman.ts`。ポケットは `DetectionSystem.pockets=true` で動きます。HUD に渡す状況（status・health・ghost・inventory）の作り方は `archive/backups/backup-before-ui-revert2-20261107/game.ts` に残っています。
- 仕上げで直すと分かっている所は、UI ラボの「残っている課題」に書いてあります。

## 確かめ方（ブラウザ）

- 遊びながらの記録：`playtest/start.bat`（または `playtest` で `python server.py`）で http://127.0.0.1:8795/ が開きます。F8 でメモ（画面とその時の状態を JSON で `playtest/runs/` に保存）、F9 でデバッグ画面。ホテル・夜会・クラブの今のページで動きます。説明は `playtest/README.md`。

- 確認用のサーバーは `start-dev.bat`（このフォルダの一番上）を1回開くと全部起動します。1つのウィンドウ（`tools/dev-servers.py`）が次の4つを受け持ち、閉じると止まります。止めません。
  - 8795：記録つきで遊ぶ（`/`、`/party`、`/club`、`/ai-lab`、`/animation-lab`、`/item-lab`、`/map-lab`、`/ui-lab`、記録の一覧 `/runs`・`/memos`）
  - 8796：このフォルダのファイル（`/club-prototype.html`、`/animation-lab.html` など）
  - 8797：ラボの画像の保存（`POST /save?name=名前` → `playtest/shots/`、git には入れません）
  - 8798：8796 と同じページを、ブラウザの画面が隠れていても描画を止めずに出します（`requestAnimationFrame` を時間で回す版。いつも今のビルドです）
- 画面の画像は、Chrome のヘッドレスで撮れます（`--headless=new --screenshot=... --window-size=1280,720`）。1回ごとに別の `--user-data-dir` を使います。

## 履歴（git）

- 2026-11-07 から、このフォルダ（`outputs/m5-prototype`）を git で管理しています。送り先は非公開の GitHub [stupidsavacan/clean-hands-dev](https://github.com/stupidsavacan/clean-hands-dev) です。
- `stupidsavacan/clean-hands` は 11/3 に作った配布用（遊べるファイルだけ）です。ここには送りません。
- 区切りのよい所でコミットして送ります。戻したい時は `git log` で場所を探し、`git diff` で何が変わったかを確かめてから戻します。
- 作り直せるページ（`index.html`、`club-prototype.html`、`party-prototype.html`、`clean-hands-mobile.html`、4つのラボ）は入れていません。取り出した後は `app/` で `npm run build:all` を実行します。
- `backup-before-…/` のフォルダは、git を使う前の控えです。新しい控えは作らず、git の履歴を使います。
