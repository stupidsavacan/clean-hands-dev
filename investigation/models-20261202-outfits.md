# 服装モデリング作業報告（2026-12-02）

## 担当範囲

- **04-15 衣服の見た目**。クラブと検証ステージで、制服、つなぎ、給仕のベスト、招待客・一般客の衣装を見分けられる。
- **13-01 人物モデル**。両ステージに専用衣装の人物が出て、CLEAN HANDS の22骨リグ・表情・歩行で動く。クラブの客 NPC は群衆の焼き込みモデルとは別の衣装を着る。

## 着手時の棚卸し

[Blender の部品台帳](../assets/characters/catalog/catalog.json)と[服装ラボの衣装台帳](../app/src/labs/outfit-inventory.json)を、クラブと検証ステージの地図・台本データと照合した。部品は既存65件、追加後73件。下の一覧では末尾の `.v1` を省略した。

| 既存の部品 | 登録名 |
|---|---|
| 頭・顔・髪 | `cast.head.male`、`cast.head.female`、`pool.head`、`cast.face.male`、`cast.face.female`、`pool.face`、`cast.hair`、`pool.hair`、`uniform.bald`、`uniform.slick`、`uniform.spiky` |
| 胴・上着・脚 | `cast.torso`、`uniform.torso`、`pool.torso`、`legacy.top`、`response.torso`、`outer.layer`、`stage.dress.oil_magnate`、`cast.legs`、`pool.legs`、`legacy.pants`、`cast.dress-legs`、`response.legs`、`stage.thobe-legs` |
| 靴・体型補正 | `uniform.feet`、`uniform.boots`、`cast.hands`、`pool.hands`、`pool.swimsuit-hip-fit`、`cast.hands.female`、`cast.female-outfit`、`uniform.short-sleeves`、`uniform.big-build`、`uniform.tee` |
| 模様・小物 | `cast.chest-details`、`photographer.vest-inlay`、`pool.details`、`uniform.delivery-inlay`、`uniform.collar`、`uniform.camera`、`legacy.accessories`、`cast.glasses`、`cast.hat`、`stage.sunglasses` |
| 役専用の一体部品 | `uniform.dress.*` の chef、cleaner、delivery、fisher、bodyguard、sommelier、driver、beachbar、pilot、masseuse、underwear、underwear_dark、underwear_female、wine_merchant、lawyer、investor、response。 `stage.dress.*` の us_police、movie_star、ferry_captain、professor。 |

既存レシピは [`assets/characters/recipes/`](../assets/characters/recipes/) の直下に43件。ラボで保存した試作は `new/` に別置き。

| 種類 | 既存レシピ |
|---|---|
| 人物・制服（生成） | `agent`、`beachbar`、`bodyguard`、`chef`、`cleaner`、`delivery`、`dj`、`dj_cast`、`dj_experiment`、`driver`、`fisher`、`guard`、`guest_dress`、`guest_suit`、`investor`、`lawyer`、`masseuse`、`photographer`、`pilot`、`response`、`sommelier`、`underwear`、`underwear_dark`、`underwear_female`、`waiter`、`wine_merchant` |
| プール客・新ステージ候補（生成） | `pool_guest_lean`、`pool_guest_resort`、`pool_guest_slim`、`pool_guest_strong`、`pool_guest_swimshorts`、`pool_guest_swimsuit`、`ferry_captain`、`movie_star`、`oil_magnate`、`professor`、`us_police` |
| 固定・別名 | 固定 `agent47`、`architect`、`operative`、`veteran`、`wardrobe`。別名 `guest_male`（`wardrobe`）。 |

| 舞台・役 | 着手時のモデル | 対応 |
|---|---|---|
| クラブの一般客・招待客 | `guest_suit`、`guest_dress`、`photographer`、`lawyer`、`wine_merchant`、`pool_guest_resort`。群衆にも同じモデルが出ていた。 | 20人に新規の8組を配分。投資家は既存の専用衣装を使用。 |
| クラブ入口・舞台前・巡回の警備／用心棒、検証ステージの見回り | `bodyguard` | 制帽と胸章付きの青い制服に統一。投資家・VIP区域・主催者の護衛は専用の `bodyguard` を使用。 |
| クラブのバーテンダー、ボトル係 | `waiter`、`sommelier` | 青緑・えんじのベストで区別。バーの `serve` に対応。 |
| クラブの技術係、検証ステージの照明係 | `delivery` | つなぎの配色と帯を舞台別に設定。クラブのラック・配線・照明と、検証ステージの作業台・ブレーカーに対応。 |
| クラブの店長、検証ステージの主催者・事務員 | `guest_suit`、`investor`、`guest_dress` | 店長は黒い上着、主催者は紫の礼装、事務員は淡青のブラウス。主催者は男性のキャスト体型を選んだ。 |
| クラブの料理人・皿洗い・DJ | `chef`、`cleaner`、`dj_experiment` | 既存の専用レシピを使用。料理・洗い場・モップの `duties`、DJ の既存演出を維持。 |

台本の参照先は [クラブの `duties`](../app/src/data/club-stage3.json) と [検証ステージの `duties`](../app/src/data/test-stage-mission.json)。

## 制作と配置

追加した8部品は `event.waistcoat`（シャツとベスト）、`event.jacket`（制服／礼装上着）、`event.coverall`（作業着の上半分）、`event.office-blouse`、`event.trousers`、`event.shoes`、`event.necktie`、`event.work-cap`。つなぎは上下を同じパレット色で組み、既存のパレット材質・低ポリゴン・共通骨格を使用した。 [部品ソース](../assets/characters/source/event_wardrobe.py)

両舞台の共通エンジンが新しい GLB を読み込む。クラブの編集用レイアウトと実行用地図に同じモデルを設定した。プレイヤーの変装は各舞台の同役の制服を参照し、警備の制帽を着る際は髪を隠す。変装 ID と職務の条件は既存データを使用する。 [モデルの読み込み](../app/src/engine/event-outfits.ts)

クラブの一般客16人・招待客4人には、群衆の衣装リストにないモデルを配置した。地図に定義されたルート点どうしが同じ階で2.5 m以内にある組には、別の衣装を割り当てた。

寸法は GLB のバインド姿勢での **X幅 × Y高さ × Z奥行（m）**。幅には水平に伸ばした両腕を含む。全行の検証は Khronos エラー0／警告0、22関節、`walk1`、マニフェストの三角形数と SHA-256 一致。画像の上段は旧モデルの例、下段は新モデル。服装ラボで正面・横・背面と35°の歩行2姿勢を撮影した。

| モデル | 三角形 | 寸法 (m) | ゲームでの配置 | 確認画像 | コミット |
|---|---:|---|---|---|---|
| `club_bar_staff` バーテンダー | 799 | 1.692 × 1.794 × 0.269 | `bartender_1`, `bartender_2` | [前後](models-outfits-club_bar_staff-20261202.png) | `8232f52` |
| `club_bottle_server` ボトル係 | 799 | 1.692 × 1.798 × 0.269 | `bottle_server` | [前後](models-outfits-club_bottle_server-20261202.png) | `6b611ef` |
| `club_guest_coral` サンゴ色のシャツ | 756 | 1.692 × 1.798 × 0.269 | `guest_03`, `guest_07`, `guest_15` | [前後](models-outfits-club_guest_coral-20261202.png) | `c995437` |
| `club_guest_ink` 濃紺スーツ | 822 | 1.692 × 1.798 × 0.269 | `guest_01`, `guest_10`, `guest_13`, `vip_1` | [前後](models-outfits-club_guest_ink-20261202.png) | `dbc6f81` |
| `club_guest_jade` 翡翠色のドレス | 638 | 1.652 × 1.782 × 0.316 | `guest_08`, `vip_2` | [前後](models-outfits-club_guest_jade-20261202.png) | `ef5ccf0` |
| `club_guest_lilac` 藤色のブラウス | 814 | 1.652 × 1.758 × 0.259 | `guest_14` | [前後](models-outfits-club_guest_lilac-20261202.png) | `f9fbdd9` |
| `club_guest_moss` 苔色のベスト | 794 | 1.692 × 1.780 × 0.269 | `guest_04`, `guest_11`, `vip_3` | [前後](models-outfits-club_guest_moss-20261202.png) | `e2c5943` |
| `club_guest_ochre` 黄土色の上着 | 817 | 1.692 × 1.794 × 0.269 | `guest_05`, `guest_09`, `guest_16` | [前後](models-outfits-club_guest_ochre-20261202.png) | `c13df94` |
| `club_guest_plum` 梅色のドレス | 638 | 1.652 × 1.760 × 0.316 | `guest_02`, `vip_4` | [前後](models-outfits-club_guest_plum-20261202.png) | `2bb9d81` |
| `club_guest_sand` 砂色のブラウス | 814 | 1.652 × 1.780 × 0.263 | `guest_06`, `guest_12` | [前後](models-outfits-club_guest_sand-20261202.png) | `4fed35a` |
| `club_manager` クラブ店長 | 822 | 1.692 × 1.794 × 0.269 | `manager` | [前後](models-outfits-club_manager-20261202.png) | `7f9460d` |
| `club_security` クラブ警備 | 896 | 1.692 × 1.810 × 0.292 | `gate_frisk`, `gate_watch`, `patrol`, `stage_guard`, `back_patrol`, `warden`（末尾の `warden` は検証） | [前後](models-outfits-club_security-20261202.png) | `9f3088f` |
| `club_technician` クラブ技術係 | 926 | 1.692 × 1.798 × 0.269 | `technician` | [前後](models-outfits-club_technician-20261202.png) | `76a604c` |
| `test_clerk` 事務員 | 814 | 1.652 × 1.758 × 0.259 | `clerk`（検証） | [前後](models-outfits-test_clerk-20261202.png) | `b06bf75` |
| `test_host` 主催者 | 822 | 1.692 × 1.798 × 0.269 | `host`（検証） | [前後](models-outfits-test_host-20261202.png) | `776152a` |
| `test_lighting` 照明係 | 934 | 1.692 × 1.780 × 0.273 | `rigger`（検証） | [前後](models-outfits-test_lighting-20261202.png) | `cc30e37` |

部品登録は `ebf76a4`、両舞台の接続と配置試験は `ff2b723`。

## 検証

- Blender 4.2.16 の背景処理で16レシピを生成。既存の `test_build_recipe.py` は5件成功。台帳の59レシピの入力検証を含む。
- [Khronos 検証](../assets/characters/source/validate.cjs)で追加 GLB 16件すべてがエラー0・警告0。
- 服装ラボで前後の立ち姿と歩行を確認。Chromium のポート5196で両ゲームの作戦を開始し、NPC と新規 GLB の読み込みを確認した。クラブは36人・新規13体分、検証ステージは5人・変装用を含め新規7体分を読み込んだ。 [クラブの表示](models-outfits-club-prototype-20261202.png) [検証ステージの表示](models-outfits-test-stage-20261202.png)
- `npm run spec` 成功。771件中770成功、失敗0、既存 TODO 1（刀・Kali Sticks の背面スロット）。型チェック成功。クラブ・検証ステージのシナリオ検査はいずれも問題なし。
- `npm run build:all` 成功。11ターゲットすべて生成。Windows の Vite が GLB をインライン資産として扱うよう `?url&inline` を指定した。

## 残り・未確認

- 警備と用心棒は現行の `guard` 変装と共通の制服。役を見た目でも分ける場合は、制服の色だけを役ごとに分ける案と、別の変装 ID にする案がある。後者は通行条件にも関わるため、役の切り分けは保留。
- 招待客の変装に着せる衣装は現行ルールでは指定されていない。案は招待客用の共通衣装を指定するか、主催者の衣装を別の変装として扱うか。今回は NPC 配置まで。
- ルート上の任意の時刻に同じ服の客が近づくか、全ジェスチャーで衣服が干渉するか、変装の受け取りから着替えまでの一連の操作は未確認。

## 最終状態

`git status --short` は出力なし。
