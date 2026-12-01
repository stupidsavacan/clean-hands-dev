# CLEAN HANDS world 担当（2026-12-01・2回目）

## 担当項目

| ID | 完了時に見えること | やったこと | 確かめたこと | 確かめていないこと |
|---|---|---|---|---|
| HD23・C13・C14・07-12・07-17 | 故障した設備へ NPC が見に来る。ブレーカーは照明係の作業で復旧する。 | `app/src/devices.ts` で設備の故障・調査・担当交代を共通化。検証ステージのブレーカーは `app/src/data/test-stage-mission.json` の仕事完了時に復旧する。コミット `c0b4632`。 | **HD23 は `app/tests/devices.test.ts` と `app/tests/script-life.test.ts` で固定。** 全設備種で NPC が調べに来ること、台本の仕事でブレーカーだけが復旧することを確認。 | ゲーム画面でブレーカーの調査から復旧まで通して見ること。 |
| HD25・02-07・02-11・02-12・02-15 | 受付台を越え、縁から上がり、受付台の指定箇所でしゃがんで遮蔽に入る。物置には自分も含めて2人まで入れる。 | `app/src/data/test-stage-layout.json` に `reception-vault`、`lobby-ledge`、`reception-cover` と物置を配置。共通エンジンが経路・遮蔽点・収納定員を使う。コミット `b3593a9`、`6ccab36`。 | **HD25 は `app/tests/world-traversal.test.ts` で固定。** 配置地点での操作、経路の到達、物置の定員を確認。ブラウザで受付台の乗り越え、[縁への移動](world-ledge-20261201.png)、[遮蔽入り](world-cover-20261201.png)、物置への出入りを確認。 | 物置に体を2人入れた時の画面。 |
| HD26・03-02 | 三人称で構えている間は Y で左右の肩が入れ替わり、構えを解くと通常の右肩に戻る。 | `app/src/camera.ts` と共通エンジンを接続。コミット `dc31db6`。 | **HD26 は `app/tests/world-input.test.ts` で固定。** 構えている間の切替、構えを解いた時の通常位置、非構え時の入力とリセットを確認。 | ブラウザで肩の左右を見比べること。 |
| HD27・03-09 | 標準配置のパッドで歩く・走る・しゃがむ・操作・構える・撃つ・視点を動かす。 | `app/src/controls.ts` に割り当てを追加し、`app/src/engine/gamepad.ts` から既存のゲーム操作へ接続。コミット `dc31db6`、`298f87c`。 | **HD27 は `app/tests/world-input.test.ts` で固定。** 標準マッピング、スティック、ボタン、休止・切断時の解除を確認。ブラウザの模擬入力で歩く・しゃがむ・構える・構えを解く動作を確認。 | 実機のパッドと、ブラウザでの残りのパッド操作。 |
| 窓・02-10 | 作業場の窓を E で開け、少し下がって E 長押しで通る。反対側から閉められる。 | 地図に `test-window` と `workshop-window` を配置。開閉に扉の状態を使い、開いている間にだけ指定経路を使える。コミット `b3593a9`。 | `02-10: the workshop window shares door state, blocks walking and permits vaulting only while open` で視線・音と、開放時だけ通れることを確認。ブラウザで[開ける](world-window-open-20261201.png)・[通過する](world-window-crossed-20261201.png)・閉める動作を確認。 | 窓と縁の手足の接点は motion 担当で確認予定。 |
| スパナ | 検証ステージで拾ったスパナを手に持ち、ラジカセを細工する。 | `app/src/engine/hold-actions.ts` と設備の台本データに必須工具を追加。ラジカセはロビーの専用台に置いた。コミット `c0b4632`、`6ccab36`。 | `app/tests/script-life.test.ts` で工具なし・途中で手放す・完遂を確認。ブラウザで[取得と細工](world-wrench-fault-20261201.png)を確認。 | なし。 |
| クラブの施錠扉 | 入口付近でカードキーを拾い、ステージ側と機材室の間の扉を解錠する。 | `app/src/data/club-layout.json`、`club-map.json`、`club-detection.json` に扉とキーを配置。カードキーは既存の持ち物用パイプラインで表示する。コミット `431c189`。 | `app/tests/item-spec.test.ts` で取得・解錠・通行・リセット、`app/tests/melee.test.ts` で床の配置を確認。ブラウザで[キーの取得と解錠](world-keycard-door-20261201.png)を確認。 | クラブで警備がこの扉を通る場面。 |

## 操作と残り

- 標準パッドは左スティックで移動、左スティック押し込みで走行、B／○でしゃがむ、X／□で操作、LT／L2で構える、RT／R2で撃つ、右スティックで視点、十字キー上で視点モード切替、右スティック押し込みで肩切替。
- UI 待ち。遮蔽地点とパッド操作の画面案内、支援機能や割り当ての設定画面。窓・縁の配置と状態を渡し、手足の接点と扉の手伸ばし（12-16）は motion 担当。
- ホテル・夜会も共通のカメラと持ち物データを参照する。肩切替を呼ぶ処理は共通エンジン側にあり、カードはクラブと検証ステージの配置。凍結した両舞台はビルドで確認した。
- 台帳参照の試験が `decisions-20261201.test.ts` の TODO を要求するため、集約時の台帳更新まで該当行を残した。クラブの配置一覧の試験はカードキー1件を期待値に追加し、既存の床・到達条件も新しいカードに適用した。

## 最終確認

- `npm run spec` は **730 件中 714 件成功、失敗 0 件、TODO 16 件**。型、仕様ページ、クラブと検証ステージのシナリオ検査も通過。
- `npm run build:all` は **11 ページ成功**。
- ブラウザ確認はこの作業ツリーの 5193 番ポートで実施。既存の確認用サーバーとは別のプロセスを使用した。

報告・画像をコミットする直前の `git status --short`

```text
A  investigation/round2-20261201-world.md
A  investigation/world-cover-20261201.png
A  investigation/world-keycard-door-20261201.png
A  investigation/world-ledge-20261201.png
A  investigation/world-window-crossed-20261201.png
A  investigation/world-window-open-20261201.png
A  investigation/world-wrench-fault-20261201.png
```
