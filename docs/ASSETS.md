# モデルの台帳

このページは `assets/` の中身から `app/scripts/spec-assets.ts` が作っています（`npm run docs`）。

**モデルを作る・直す前に、ここで同じ物がないか探してください。** 同じ名前のモデルが別のフォルダにできると `tests/assets.test.ts` が落ちます（2026-12-02：前からあったワイヤーを作り直してしまったため）。

## フォルダごとの作り方とゲームへの入り方

| フォルダ | 中身 | 作り方 | ゲームへの入り方 | 見る所 | 数 |
|---|---|---|---|---|---|
| `assets/briefcase` | ブリーフケース（ふたが開く）。items の briefcase より優先 | `source/` | `scripts/embed-items.mjs`（OWN） | 持ち物ラボ | 1 |
| `assets/characters` | 人物（NPC・変装・客）。服装レシピから作る | `assets/characters/source`（服装ラボのレシピ。README） | `scripts/embed-npcs.mjs` → `src/npc-data.ts`。club_*・test_* は `src/engine/event-outfits.ts` が直接読む | 服装ラボ | 60 |
| `assets/guns` | 銃（作り込み版） | `source/` | `scripts/embed-guns.mjs` → `src/gun-data.ts`（hd） | アニメーションラボ | 12 |
| `assets/guns-simple` | 銃（簡易版。ゲームの既定） | `source/` | `scripts/embed-guns.mjs`（simple）・`embed-combat.mjs`（麻酔銃） | アニメーションラボ | 8 |
| `assets/items` | 持ち物（道具・近接武器・投げる物） | `source/build_items.py`（Blender。README） | `scripts/embed-items.mjs` → `src/item-data.ts` | 持ち物ラボ | 21 |
| `assets/locker` | ロッカー | — | 使われていない（モデル図鑑だけ） | モデル図鑑 | 1 |
| `assets/m55-combat` | 撃ち合い：警備の拳銃・消音ピストル・突撃銃・短機関銃・弾・銃口の火・車・木箱・プランター・カウンター | `source/`（Blender） | `scripts/embed-combat.mjs` → `src/combat-data.ts` | 戦闘ラボ | 13 |
| `assets/outfits` | 服装ラボの部品の元（07 の上着） | `agent07-jacket/build_jacket.py` | 服装ラボだけ | 服装ラボ | 2 |
| `assets/player-wardrobe` | 主人公（07）の体・髪・服 | `source/build_player_wardrobe.py`（Blender） | `scripts/embed-npcs.mjs` → `src/player-data.ts` | 服装ラボ・アニメーションラボ | 1 |
| `assets/props` | 仕草と設備の小物（テレビ・ラジカセ・掃除機・シンク・遺体袋・保管箱など） | `source/build_props.py`（Blender。README） | `scripts/embed-props.mjs` → `src/prop-data.ts` | アニメーションラボ | 12 |
| `assets/toolbox` | 工具箱。items の toolbox より優先 | `source/` | `scripts/embed-items.mjs`（OWN） | 持ち物ラボ | 1 |
| `assets/wire` | M3 のワイヤー（巻いた形・張った形の2つ） | `build_wire.py` | 使われていない（モデル図鑑だけ） | モデル図鑑 | 1 |

## 同じ名前のモデル

| 名前 | フォルダ | わけ |
|---|---|---|
| `briefcase` | briefcase・items | items のものは古い簡易版。ゲームは assets/briefcase を使う |
| `compact_smg` | guns・guns-simple | guns（作り込み）と guns-simple（簡易）の2組を意図して持つ |
| `hunting_rifle` | guns・guns-simple | 同上 |
| `machine_pistol` | guns・guns-simple | 同上 |
| `revolver` | guns・guns-simple | 同上 |
| `shotgun_short` | guns・guns-simple | 同上 |
| `shotgun` | guns・guns-simple | 同上 |
| `sniper_rifle` | guns・guns-simple | 同上 |
| `tranq_pistol` | guns・guns-simple | 同上 |
| `toolbox` | items・toolbox | items のものは古い簡易版。ゲームは assets/toolbox を使う |
| `wire` | items・wire | ゲームは items の wire（2026-12-02）。assets/wire は前の M3 の物で、図鑑だけ。どちらかにまとめる（未決） |

## リポジトリの外にあるモデル

ゲームのビルドはどれも読みません（2026-12-02 から）。モデル図鑑（`src/model-gallery-manifest.ts`）は一部を読みます。

| 場所 | 中身 |
|---|---|
| outputs/character-revision | 人物の前の作業場所（Astra の再制作、blend・作業画像 290MB）。モデル32体は assets/characters と同じ中身。blend はここにだけある |
| outputs/player-wardrobe | 主人公の前の作業場所。モデル・作り方・blend は assets/player-wardrobe に写した |
| outputs/repaired | 11/01 ごろの修理版の人物・小物（モデル図鑑が読む） |
| outputs/models、outputs/baseline-20261031-1034 | 10/31 の基準モデル（モデル図鑑が読む） |
| outputs/protagonist-studies-20261028、astra-*、emma-*、lowpoly-women-study、claude-spa-attendant | 人物の試作（モデル図鑑が読む） |
| outputs/m6-observatory | 未マージの天文台の舞台（ブランチ stage/observatory） |
| Documents/clean-hands | 11/03 の配布用リポジトリ（stupidsavacan/clean-hands）。models/ の下に未コミットの銃・持ち物がある |

## すべてのモデル（133）

| フォルダ | 名前 | 使われ方 | 大きさ | パス |
|---|---|---|---|---|
| briefcase | `briefcase` | ゲーム | 56 KB | `assets/briefcase/models/briefcase/briefcase.glb` |
| characters | `agent` | 服装ラボ | 106 KB | `assets/characters/models/agent/agent.glb` |
| characters | `beachbar` | ゲーム | 108 KB | `assets/characters/models/beachbar/beachbar.glb` |
| characters | `bodyguard` | ゲーム | 104 KB | `assets/characters/models/bodyguard/bodyguard.glb` |
| characters | `chef` | ゲーム | 114 KB | `assets/characters/models/chef/chef.glb` |
| characters | `cleaner` | ゲーム | 105 KB | `assets/characters/models/cleaner/cleaner.glb` |
| characters | `club_bar_staff` | ゲーム（舞台の衣装） | 114 KB | `assets/characters/models/club_bar_staff/club_bar_staff.glb` |
| characters | `club_bottle_server` | ゲーム（舞台の衣装） | 114 KB | `assets/characters/models/club_bottle_server/club_bottle_server.glb` |
| characters | `club_guest_coral` | ゲーム（舞台の衣装） | 108 KB | `assets/characters/models/club_guest_coral/club_guest_coral.glb` |
| characters | `club_guest_ink` | ゲーム（舞台の衣装） | 116 KB | `assets/characters/models/club_guest_ink/club_guest_ink.glb` |
| characters | `club_guest_jade` | ゲーム（舞台の衣装） | 97 KB | `assets/characters/models/club_guest_jade/club_guest_jade.glb` |
| characters | `club_guest_lilac` | ゲーム（舞台の衣装） | 114 KB | `assets/characters/models/club_guest_lilac/club_guest_lilac.glb` |
| characters | `club_guest_moss` | ゲーム（舞台の衣装） | 112 KB | `assets/characters/models/club_guest_moss/club_guest_moss.glb` |
| characters | `club_guest_ochre` | ゲーム（舞台の衣装） | 115 KB | `assets/characters/models/club_guest_ochre/club_guest_ochre.glb` |
| characters | `club_guest_plum` | ゲーム（舞台の衣装） | 97 KB | `assets/characters/models/club_guest_plum/club_guest_plum.glb` |
| characters | `club_guest_sand` | ゲーム（舞台の衣装） | 115 KB | `assets/characters/models/club_guest_sand/club_guest_sand.glb` |
| characters | `club_manager` | ゲーム（舞台の衣装） | 116 KB | `assets/characters/models/club_manager/club_manager.glb` |
| characters | `club_security` | ゲーム（舞台の衣装） | 124 KB | `assets/characters/models/club_security/club_security.glb` |
| characters | `club_technician` | ゲーム（舞台の衣装） | 127 KB | `assets/characters/models/club_technician/club_technician.glb` |
| characters | `delivery` | ゲーム | 113 KB | `assets/characters/models/delivery/delivery.glb` |
| characters | `dj_cast` | 服装ラボ | 117 KB | `assets/characters/models/dj_cast/dj_cast.glb` |
| characters | `dj_experiment` | ゲーム | 122 KB | `assets/characters/models/dj_experiment/dj_experiment.glb` |
| characters | `dj` | 服装ラボ | 119 KB | `assets/characters/models/dj/dj.glb` |
| characters | `driver` | ゲーム | 108 KB | `assets/characters/models/driver/driver.glb` |
| characters | `ferry_captain` | 服装ラボ | 127 KB | `assets/characters/models/ferry_captain/ferry_captain.glb` |
| characters | `fisher` | ゲーム | 117 KB | `assets/characters/models/fisher/fisher.glb` |
| characters | `guard` | ゲーム | 107 KB | `assets/characters/models/guard/guard.glb` |
| characters | `guest_dress` | ゲーム | 105 KB | `assets/characters/models/guest_dress/guest_dress.glb` |
| characters | `guest_suit` | ゲーム | 101 KB | `assets/characters/models/guest_suit/guest_suit.glb` |
| characters | `investor` | ゲーム | 110 KB | `assets/characters/models/investor/investor.glb` |
| characters | `lawyer` | ゲーム | 106 KB | `assets/characters/models/lawyer/lawyer.glb` |
| characters | `masseuse` | ゲーム | 106 KB | `assets/characters/models/masseuse/masseuse.glb` |
| characters | `movie_star` | 服装ラボ | 104 KB | `assets/characters/models/movie_star/movie_star.glb` |
| characters | `new_1afa39789f20401799d513b7910780e3` | 服装ラボ | 108 KB | `assets/characters/models/new/new_1afa39789f20401799d513b7910780e3/new_1afa39789f20401799d513b7910780e3.glb` |
| characters | `new_4994de7caa23474b9fcdb9b6768782a8` | 服装ラボ | 138 KB | `assets/characters/models/new/new_4994de7caa23474b9fcdb9b6768782a8/new_4994de7caa23474b9fcdb9b6768782a8.glb` |
| characters | `new_98b1e45ec2d34bfe9e566631f164653d` | 服装ラボ | 147 KB | `assets/characters/models/new/new_98b1e45ec2d34bfe9e566631f164653d/new_98b1e45ec2d34bfe9e566631f164653d.glb` |
| characters | `new_9d0e28b709704d9fa1da4227c3e324e0` | 服装ラボ | 123 KB | `assets/characters/models/new/new_9d0e28b709704d9fa1da4227c3e324e0/new_9d0e28b709704d9fa1da4227c3e324e0.glb` |
| characters | `new_ad2b76cacf9648608627bc03ed086241` | 服装ラボ | 150 KB | `assets/characters/models/new/new_ad2b76cacf9648608627bc03ed086241/new_ad2b76cacf9648608627bc03ed086241.glb` |
| characters | `new_c1e6ba5ae0554db0b8aaee10bf48982e` | 服装ラボ | 147 KB | `assets/characters/models/new/new_c1e6ba5ae0554db0b8aaee10bf48982e/new_c1e6ba5ae0554db0b8aaee10bf48982e.glb` |
| characters | `new_d8af700170c1482e8b81eb3cf5db5883` | 服装ラボ | 148 KB | `assets/characters/models/new/new_d8af700170c1482e8b81eb3cf5db5883/new_d8af700170c1482e8b81eb3cf5db5883.glb` |
| characters | `oil_magnate` | 服装ラボ | 186 KB | `assets/characters/models/oil_magnate/oil_magnate.glb` |
| characters | `photographer` | ゲーム | 115 KB | `assets/characters/models/photographer/photographer.glb` |
| characters | `pilot` | ゲーム | 109 KB | `assets/characters/models/pilot/pilot.glb` |
| characters | `pool_guest_lean` | ゲーム | 112 KB | `assets/characters/models/pool_guest_lean/pool_guest_lean.glb` |
| characters | `pool_guest_resort` | ゲーム | 108 KB | `assets/characters/models/pool_guest_resort/pool_guest_resort.glb` |
| characters | `pool_guest_slim` | ゲーム | 116 KB | `assets/characters/models/pool_guest_slim/pool_guest_slim.glb` |
| characters | `pool_guest_strong` | 服装ラボ | 112 KB | `assets/characters/models/pool_guest_strong/pool_guest_strong.glb` |
| characters | `pool_guest_swimshorts` | ゲーム | 112 KB | `assets/characters/models/pool_guest_swimshorts/pool_guest_swimshorts.glb` |
| characters | `pool_guest_swimsuit` | ゲーム | 117 KB | `assets/characters/models/pool_guest_swimsuit/pool_guest_swimsuit.glb` |
| characters | `professor` | 服装ラボ | 108 KB | `assets/characters/models/professor/professor.glb` |
| characters | `response` | ゲーム | 161 KB | `assets/characters/models/response/response.glb` |
| characters | `sommelier` | ゲーム | 108 KB | `assets/characters/models/sommelier/sommelier.glb` |
| characters | `test_clerk` | ゲーム（舞台の衣装） | 114 KB | `assets/characters/models/test_clerk/test_clerk.glb` |
| characters | `test_host` | ゲーム（舞台の衣装） | 116 KB | `assets/characters/models/test_host/test_host.glb` |
| characters | `test_lighting` | ゲーム（舞台の衣装） | 127 KB | `assets/characters/models/test_lighting/test_lighting.glb` |
| characters | `underwear_dark` | ゲーム | 106 KB | `assets/characters/models/underwear_dark/underwear_dark.glb` |
| characters | `underwear_female` | ゲーム | 108 KB | `assets/characters/models/underwear_female/underwear_female.glb` |
| characters | `underwear` | ゲーム | 106 KB | `assets/characters/models/underwear/underwear.glb` |
| characters | `us_police` | 服装ラボ | 122 KB | `assets/characters/models/us_police/us_police.glb` |
| characters | `waiter` | ゲーム | 101 KB | `assets/characters/models/waiter/waiter.glb` |
| characters | `wine_merchant` | ゲーム | 104 KB | `assets/characters/models/wine_merchant/wine_merchant.glb` |
| guns | `compact_smg` | ゲーム | 71 KB | `assets/guns/models/compact_smg/compact_smg.glb` |
| guns | `hunting_rifle` | ゲーム | 101 KB | `assets/guns/models/hunting_rifle/hunting_rifle.glb` |
| guns | `machine_pistol` | ゲーム | 69 KB | `assets/guns/models/machine_pistol/machine_pistol.glb` |
| guns | `revolver` | ゲーム | 79 KB | `assets/guns/models/revolver/revolver.glb` |
| guns | `shotgun_short` | ゲーム | 82 KB | `assets/guns/models/shotgun_short/shotgun_short.glb` |
| guns | `shotgun` | ゲーム | 94 KB | `assets/guns/models/shotgun/shotgun.glb` |
| guns | `sniper_rifle` | ゲーム | 140 KB | `assets/guns/models/sniper_rifle/sniper_rifle.glb` |
| guns | `tranq_pistol` | ゲーム | 55 KB | `assets/guns/models/tranq_pistol/tranq_pistol.glb` |
| guns | `pistol_guard_detail` | 使わない（戻した物） | 77 KB | `assets/guns/unused-reverted/pistol_guard_detail/pistol_guard_detail.glb` |
| guns | `pistol_guard_hd` | 使わない（戻した物） | 70 KB | `assets/guns/unused-reverted/pistol_guard_hd/pistol_guard_hd.glb` |
| guns | `pistol_silenced_detail` | 使わない（戻した物） | 124 KB | `assets/guns/unused-reverted/pistol_silenced_detail/pistol_silenced_detail.glb` |
| guns | `pistol_silenced_hd` | 使わない（戻した物） | 72 KB | `assets/guns/unused-reverted/pistol_silenced_hd/pistol_silenced_hd.glb` |
| guns-simple | `compact_smg` | ゲーム | 20 KB | `assets/guns-simple/models/compact_smg/compact_smg.glb` |
| guns-simple | `hunting_rifle` | ゲーム | 28 KB | `assets/guns-simple/models/hunting_rifle/hunting_rifle.glb` |
| guns-simple | `machine_pistol` | ゲーム | 19 KB | `assets/guns-simple/models/machine_pistol/machine_pistol.glb` |
| guns-simple | `revolver` | ゲーム | 24 KB | `assets/guns-simple/models/revolver/revolver.glb` |
| guns-simple | `shotgun_short` | ゲーム | 24 KB | `assets/guns-simple/models/shotgun_short/shotgun_short.glb` |
| guns-simple | `shotgun` | ゲーム | 25 KB | `assets/guns-simple/models/shotgun/shotgun.glb` |
| guns-simple | `sniper_rifle` | ゲーム | 36 KB | `assets/guns-simple/models/sniper_rifle/sniper_rifle.glb` |
| guns-simple | `tranq_pistol` | ゲーム | 17 KB | `assets/guns-simple/models/tranq_pistol/tranq_pistol.glb` |
| items | `bottle` | ゲーム | 12 KB | `assets/items/models/bottle/bottle.glb` |
| items | `brick` | ゲーム | 6 KB | `assets/items/models/brick/brick.glb` |
| items | `briefcase` | 使わない（専用版がある） | 12 KB | `assets/items/models/briefcase/briefcase.glb` |
| items | `camera` | ゲーム | 9 KB | `assets/items/models/camera/camera.glb` |
| items | `cellar_key` | ゲーム | 9 KB | `assets/items/models/cellar_key/cellar_key.glb` |
| items | `coin` | ゲーム | 6 KB | `assets/items/models/coin/coin.glb` |
| items | `crowbar` | ゲーム | 8 KB | `assets/items/models/crowbar/crowbar.glb` |
| items | `frying_pan` | ゲーム | 12 KB | `assets/items/models/frying_pan/frying_pan.glb` |
| items | `hammer` | ゲーム | 8 KB | `assets/items/models/hammer/hammer.glb` |
| items | `katana` | ゲーム | 13 KB | `assets/items/models/katana/katana.glb` |
| items | `keycard` | ゲーム | 6 KB | `assets/items/models/keycard/keycard.glb` |
| items | `kitchen_knife` | ゲーム | 7 KB | `assets/items/models/kitchen_knife/kitchen_knife.glb` |
| items | `lockpick` | ゲーム | 6 KB | `assets/items/models/lockpick/lockpick.glb` |
| items | `mop` | ゲーム | 11 KB | `assets/items/models/mop/mop.glb` |
| items | `poison_lethal` | ゲーム | 11 KB | `assets/items/models/poison_lethal/poison_lethal.glb` |
| items | `toolbox` | 使わない（専用版がある） | 10 KB | `assets/items/models/toolbox/toolbox.glb` |
| items | `tray` | ゲーム | 12 KB | `assets/items/models/tray/tray.glb` |
| items | `wire_earphones` | ゲーム | 22 KB | `assets/items/models/wire_earphones/wire_earphones.glb` |
| items | `wire_tape` | ゲーム | 8 KB | `assets/items/models/wire_tape/wire_tape.glb` |
| items | `wire` | ゲーム | 17 KB | `assets/items/models/wire/wire.glb` |
| items | `wrench` | ゲーム | 8 KB | `assets/items/models/wrench/wrench.glb` |
| locker | `locker` | 図鑑だけ | 31 KB | `assets/locker/locker.glb` |
| m55-combat | `ammo_pickup` | ゲーム | 11 KB | `assets/m55-combat/models/ammo_pickup/ammo_pickup.glb` |
| m55-combat | `car_sedan_blue` | ゲーム | 30 KB | `assets/m55-combat/models/car_sedan_blue/car_sedan_blue.glb` |
| m55-combat | `car_sedan_grey` | ゲーム | 30 KB | `assets/m55-combat/models/car_sedan_grey/car_sedan_grey.glb` |
| m55-combat | `car_sedan_white` | ゲーム | 30 KB | `assets/m55-combat/models/car_sedan_white/car_sedan_white.glb` |
| m55-combat | `counter_bar_2m` | ゲーム | 12 KB | `assets/m55-combat/models/counter_bar_2m/counter_bar_2m.glb` |
| m55-combat | `crate` | ゲーム | 17 KB | `assets/m55-combat/models/crate/crate.glb` |
| m55-combat | `muzzle_flash` | ゲーム | 5 KB | `assets/m55-combat/models/muzzle_flash/muzzle_flash.glb` |
| m55-combat | `pistol_guard` | ゲーム | 14 KB | `assets/m55-combat/models/pistol_guard/pistol_guard.glb` |
| m55-combat | `pistol_silenced` | ゲーム | 21 KB | `assets/m55-combat/models/pistol_silenced/pistol_silenced.glb` |
| m55-combat | `planter_1x1` | ゲーム | 10 KB | `assets/m55-combat/models/planter_1x1/planter_1x1.glb` |
| m55-combat | `planter_3x1` | ゲーム | 12 KB | `assets/m55-combat/models/planter_3x1/planter_3x1.glb` |
| m55-combat | `rifle_npc` | ゲーム | 21 KB | `assets/m55-combat/models/rifle_npc/rifle_npc.glb` |
| m55-combat | `smg` | ゲーム | 18 KB | `assets/m55-combat/models/smg/smg.glb` |
| outfits | `agent07-jacket` | 服装ラボ | 133 KB | `assets/outfits/agent07-jacket/agent07-jacket.glb` |
| outfits | `catalog` | 服装ラボ | 488 KB | `assets/outfits/agent07-jacket/catalog.glb` |
| player-wardrobe | `player_wardrobe` | ゲーム | 177 KB | `assets/player-wardrobe/models/player_wardrobe.glb` |
| props | `body_bag` | ゲーム | 19 KB | `assets/props/models/body_bag/body_bag.glb` |
| props | `boombox` | ゲーム | 28 KB | `assets/props/models/boombox/boombox.glb` |
| props | `desk_pc` | ゲーム | 16 KB | `assets/props/models/desk_pc/desk_pc.glb` |
| props | `dj_desk` | ゲーム | 148 KB | `assets/props/models/dj_desk/dj_desk.glb` |
| props | `moving_head` | ゲーム | 54 KB | `assets/props/models/moving_head/moving_head.glb` |
| props | `phone` | ゲーム | 5 KB | `assets/props/models/phone/phone.glb` |
| props | `radio` | ゲーム | 7 KB | `assets/props/models/radio/radio.glb` |
| props | `sink` | ゲーム | 49 KB | `assets/props/models/sink/sink.glb` |
| props | `storage_crate` | ゲーム | 12 KB | `assets/props/models/storage_crate/storage_crate.glb` |
| props | `tv` | ゲーム | 8 KB | `assets/props/models/tv/tv.glb` |
| props | `vacuum` | ゲーム | 13 KB | `assets/props/models/vacuum/vacuum.glb` |
| props | `wine_glass` | ゲーム | 15 KB | `assets/props/models/wine_glass/wine_glass.glb` |
| toolbox | `toolbox` | ゲーム | 68 KB | `assets/toolbox/models/toolbox/toolbox.glb` |
| wire | `wire` | 図鑑だけ | 56 KB | `assets/wire/wire.glb` |
