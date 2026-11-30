# HITMAN の実際の挙動の調査（ROADMAP2「検索が必要」11行・45件）

2026-12-01、担当 research（Claude Opus 5.5）。依頼は [backlog-20261201.md](backlog-20261201.md) の「research」欄。コードと `app/src/data/hitman-decisions.json` は変えていない。

## 読み方

- 「調べたこと」は ROADMAP2 の「検索で確認すること」への答え。対象は HITMAN（2016）〜 World of Assassination（WoA）。
- 出典の確かさ：**公式**（IOI の公式ページ・パッチノート・公式マニュアル）＞ **開発の解説**（開発者の話を元にした記事）＞ **攻略・Wiki**（ファンの資料）。
- Hitman Wiki（fandom）は本文を取れなかった（HTTP 402）。Wiki の内容は検索結果の抜粋で読んだので「Wiki 抜粋」と書いた。ほかに 403 で本文を取れなかったページも同じ扱いにした。
- 出典が見つからない所、資料どうしが食い違う所は **未確認** と書いた。
- 「案」は採用を決めるものではない。採用は利用者が決める。新しい決めになるもの（台帳に行を足すもの）は「新しい決めが要る」と書いた。
- ホテル（`app/src/main.ts`）と夜会（`app/src/party/`）は凍結なので、案はどれも共通エンジンとクラブ・テスト用ステージでの話にした。

### 主な出典

| 略号 | 出典 | 種類 |
|---|---|---|
| [MAN] | Feral Interactive「HITMAN マニュアル」 https://www.feralinteractive.com/en/manual/hitman/latest/linux/ | 公式（移植版のマニュアル） |
| [AI] | Tommy Thompson「The AI of HITMAN (2016)」Game Developer https://gamedeveloper.com/design/the-ai-of-hitman-2016- | 開発の解説 |
| [MODES] | IOI「Game Modes」 https://ioi.dk/hitman/game-modes | 公式 |
| [ET] | 「Designing the Elusive Targets system in 2016's Hitman」Game Developer https://gamedeveloper.com/design/designing-the-elusive-targets-system-in-2016-s-i-hitman-i- | 開発者の寄稿 |
| [P2205] | IOI パッチノート 2022-05-24 https://ioi.dk/hitman/patch-notes/2022/may-patch-notes | 公式 |
| [P2210] | IOI パッチノート 2022-10-06 https://ioi.dk/hitman/patch-notes/2022/october-patch-notes | 公式（検索抜粋で確認） |
| [P2608] | IOI パッチノート 2026-08-26 https://ioi.dk/hitman/patch-notes/2026/game-update-3-280 | 公式（検索抜粋で確認） |
| [NPC] | Hitman Wiki「NPC」 https://hitman.fandom.com/wiki/NPC | Wiki 抜粋 |
| [BLEND] | Hitman Wiki「Blend in」 https://hitman.fandom.com/wiki/Blend_in | Wiki 抜粋 |

---

## 1. 死亡者の回収（A10、06-14）

**調べたこと**

- 見つかった死体は、警備が死体袋に入れ、いちばん近い警備室まで引きずって運ぶ（Blood Money 以降）。袋に入った後はプレイヤーは引きずれないが、持ち物は取れる。服は Blood Money では取れず、以降の作品では取れる。[NPC]
- 運ぶ前の段階：死体の発見は近くの人に知らされ、警備が反応する（[AI] の「Dead Body」の仕組み）。発見は「状況（situation）」として周りの人に役（逃げる・知らせる・捜す）を割り当てる。[AI]
- 気絶者は扱いが別。気絶した人はほかの NPC（作品によっては警備）に見つかると起こされる。隠し場所に入れた気絶者は任務の終わりまで起きない。[NPC]。起こされた人は、背後から眠らせた場合を除き、襲った人として 47 を名指しする（GameSpot 攻略 https://www.gamespot.com/articles/hitman-walkthrough/1100-6152106/ 、抜粋）。
- 隠し場所1つに入る体は2つまで（[MAN]、Gamepressure https://www.gamepressure.com/hitman-iii/bodies-how-to-get-rid-of-them/zee225 ）。
- **未確認**：袋詰めを始めるまでの時間、何人で運ぶか、運ぶ途中の死体を別の警備が見たら再び発見になるか、WoA の全舞台で必ず袋詰めになるか。

**CLEAN HANDS に入れる案**

1. 発見された死体に「回収」の仕事を作り、発見した警備（HD09 の応援2人の中から1人）が、袋に入れて舞台ごとの保管先（B08 と同じ場所の指定）まで運ぶ。運ばれた後は引きずれない。気絶者は今の救助（`body-rescue.ts`）のまま分ける。
   変わるファイル：`app/src/incidents.ts`（回収の事件）、`app/src/body-rescue.ts`（気絶と死亡の分け目）、`app/src/engine/game.ts`、クラブの保管先は `app/src/data/club-stage3.json`。動きは `app/src/rescue-pose.ts` の流れを流用。
2. 運ぶまではせず、死体袋をかけて「その場で閉じる」だけにする（引きずれない・発見済みとして再発見されない）。動きと経路を作らずに済む。
   変わるファイル：`app/src/incidents.ts`、`app/src/engine/game.ts`。

- 新しい決めが要る（回収するか、どこまで運ぶか）。保管先は B08 と同じく舞台側で指定。
- 担当の目安：incidents（事件と担当）＋ motion（袋詰め・引きずりの動き）。

---

## 2. 落とし物と所有権（B03 B04 B09 B10 B11 D07、06-05）

**調べたこと**

- 一般の人（警備でない人）が落ちている武器を見つけると、自分では持たずに近くの警備を呼びに行き、警備が来て片付ける。開発者の話として PC Gamer が紹介（https://pcgamer.com/hitmans-npc-ai-could-mean-a-return-to-form-for-agent-47 、本文は取れず検索抜粋）。警備は落ちている武器そのものにも反応する。[AI]
- 警備は拾った武器を保管場所（警備室・ロッカー・格納庫の箱など、舞台による）まで持って行く。これで護衛を対象から引き離す攻略が知られている（Gameranx の Hitman 2 攻略 https://gameranx.com/features/id/165608/article/hitman-2-2018-isle-of-sgail-the-ark-society-silent-assassin-suit-only-guide/ 、TrueAchievements https://www.trueachievements.com/a213736/security-defeated-achievement 、Gamepur の Elusive Target 攻略。いずれも抜粋）。
- 落としたブリーフケースやコインでも人を寄せられる（TV Tropes Hitman 2 https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/Hitman2 、抜粋）。
- 拾うこと自体の扱い：武器などを服に合わない形で見せて持つと「違法な物」になり、見た人が怪しむ（警備の服なら武器を見せてよい）。[MAN]
- **未確認**：持ち主のいる物（財布・鍵など）を取った時に「盗み」として反応する仕組みは見つからなかった。HITMAN の反応は「違法な物かどうか」と「違法な行為を見られたか」で、物の持ち主は見ていないと思われるが、根拠となる資料はない。NPC どうしの物の受け渡し（B11）も、武器を「警備に知らせる→警備が拾う」形のほかは見つからなかった。

**CLEAN HANDS に入れる案**

1. 落とし物を「違法（武器）」「怪しい（ケースなど）」「無害」に分ける。違法な物を一般の人が見つけたら近い警備を呼びに行き（B04）、警備が拾って保管先へ運ぶ。所有権（B09・B10・D07）は HITMAN に見当たらないので作らず、拾う行為の判定は今の「違法な物」の判定に任せる。
   変わるファイル：`app/src/items.ts` / `app/src/item-data.ts`（分類）、`app/src/ai.ts`（一般の人が警備を呼ぶ。足す形で小さく）、`app/src/incidents.ts`（落とし物の事件）。落下銃の回収（既存）を一般の物に広げる。
2. 1 に加えて、CLEAN HANDS 独自に「持ち主」を持たせ、持ち主の物を見られて取ると盗みとして警備に知らせる。HITMAN に無いので台帳では「わざと違える」か「利用者に聞く」になる。
   変わるファイル：`app/src/item-data.ts`、`app/src/detection.ts`、`app/src/ai.ts`。

- 新しい決めが要る（所有権を作るか）。保管先（B08）は舞台側で指定。
- 担当の目安：incidents（通報と事件）＋ world（保管先までの運搬は「回収の移動とモーション」と共通）。

---

## 3. 立入違反の同行誘導（D03）

**調べたこと**

- 立入禁止の所に合わない服でいると見つかると「立入違反」になり、警備が出口まで連れて行こうとする。従えば怪しまれない。[MAN]
- 何度連れ出されても警備は怪しみを強めない（何度でも試せる）。ただし 2016 では Silent Assassin を失う（TV Tropes HITMAN 2016 https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/HITMAN2016 、抜粋）。
- 立入違反の所では、見つかりかけた NPC はその場所を調べに来る（speedrun.com の攻略、抜粋）。
- Freelancer では、連れ出しが始まるまでに猶予がある（検索抜粋。**未確認**）。
- 敵対区域では警告なしに攻撃される（HD08 で決めた形）。
- **未確認**：途中で逆らった・走って離れた場合の細かい分岐（何秒で敵対に変わるか、どこまで連れて行くか）。出典を見つけられなかった。

**CLEAN HANDS に入れる案**

1. 今の「警告→拘束」の前に「同行」の段階を足す。警備が出口（舞台データで指定する点）まで先に歩き、プレイヤーがついて来れば違反を解く。付いて来ない・離れると今の拘束へ移る。繰り返しても怪しみは上げない。
   変わるファイル：`app/src/ai.ts`（立入違反の流れに段階を足す）、`app/src/detection.ts`、出口の点は `app/src/data/club-detection.json` か `club-stage3.json`。
2. 同行はせず、警告の後に「出口の方を指して見送る」だけにする（警備は動かず、プレイヤーが一定時間で範囲を出れば解く）。
   変わるファイル：`app/src/ai.ts`、`app/src/detection.ts`。

- 新しい決めが要る（逆らった時の分岐が資料にないため）。HD08（敵対区域）は変えない。
- 担当の目安：incidents（視認と通報の流れ）または crowd（警備の歩き）。

---

## 4. 職務行動と溶け込み（D06 D09、04-10 04-11 04-12 04-16）

**調べたこと**

- 溶け込み（blend in）の場所は決まった所（多くはその服に合う作業場所）で、使っている間は、普段なら見破る人（enforcer）にも見破られない。[BLEND]
- ただし捜索中や、近くで爆発・銃声などがあった後は見破られることがあり、場所が使えなくなる。背中に長物を背負っていると使えない場所もある。[BLEND]
- 見破る人（enforcer）は服ごとに決まっている（例：Berlin では帽子の色で分かれる）。[BLEND] の抜粋。
- 服で合法になる行為：給仕・料理人・バーテンなどの服なら、人前で飲食物に毒を入れても怪しまれない（TV Tropes Hitman 3 https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/Hitman3 、抜粋）。その部署の服がないと使えない台車などもある（Gamepressure Hitman 3 変装 https://www.gamepressure.com/hitman-iii/disguise-how-to-change-it/z1e228 、抜粋）。
- 武器を見せて持ってよいかも服で決まる（警備の服なら可）。[MAN]
- 違法な行為（服を奪う所、引きずる所など）を見られると怪しまれる。[MAN]
- **未確認**：「職務行動」の全一覧と、1つの行為が服によって合法／違法に変わる表。公式の一覧は見つからなかった。

**CLEAN HANDS に入れる案**

1. 行為ごとに「合法になる服の一覧」を持つデータ（例：飲み物に毒＝給仕・バーテン、長物を見せる＝警備）を作り、今の違法判定がそれを引く。溶け込み場所は舞台データに置き、使用中は見破る人にも見破られない、捜索中は使えない、とする。
   変わるファイル：`app/src/detection.ts`、`app/src/data/club-actions.json` / `club-detection.json`（データ）、`app/src/engine/data-script.ts`（溶け込み場所）。
2. 溶け込みだけを先に入れ（クラブのバー・清掃などに数か所）、職務行動は今の給仕・任務専用のまま。
   変わるファイル：`app/src/detection.ts`、`app/src/data/club-stage3.json`。

- HD16（捜索中は警備が見破る人になる）と合う：捜索中は溶け込みが効かない形にすれば、既存の決めは変えずに済む。
- 担当の目安：crowd（会話・予定・仕事）＋ incidents（視認）。

---

## 5. 事件の優先順位と記憶の扱い（E06 E11 E12、05-13）

**調べたこと**

- HITMAN の NPC は「一般の人」と「警備」に分かれ、知っていること・選べる目標が違う。一般の人は戦わず、怪しむ・問い詰める・警備に知らせる。[AI]
- 出来事（死体の発見、変装の発覚、対象の逃走など）は「状況」として近くの人を1つの組にまとめ、役を割り当てる。[AI]
- 捜索の例：時間切れで一番近い警備が最後に見た場所を調べ、いなければほかの護衛が近くへ散る。追加の人は、最初の人が見つけられなかった時だけ加わる。[AI]
- 重なった時：群衆の人は、いくつもの反応範囲に入っていると、気分にいちばん響く反応を選ぶ。一度動揺すると落ち着かない。[AI]
- 記憶と伝達：各人が自分の知識（最後に見た位置、物の履歴）を持つ。目で見たことはすぐに分かるが、全体で共有する情報は一定の間隔でしか更新されず、その遅れが隙になる。[AI]
- 起こされた気絶者は襲った人を伝える（1 の項）。
- **未確認**：警備どうしで、性質の違う事件（例：死体と落とし物）が重なった時の優先の表、情報が「古くなる」までの時間。公式の数字は見つからなかった。設備の状態を誰が知っているか（停電に気づくのは誰か）も見つからなかった。

**CLEAN HANDS に入れる案**

1. 事件に「重さ」（戦闘＞死体＞気絶者＞違法な物＞設備＞音）を付け、警備は重い方を取る。同じ重さなら近い方。最初の担当が片付けられなかった時だけ応援を足す（[AI] の捜索の形）。HD09 の応援2人は「死体」の時の決まりとして残す。
   変わるファイル：`app/src/incidents.ts`（重さ・取り合い）、`app/src/guard-team.ts`、`app/src/ai.ts`（足す形で小さく）。
2. 記憶を「目で見た（すぐ）」と「知らされた（遅れて届き、一定時間で古くなる）」の2種に分け、NPC ごとに持つ。設備の状態も同じ形で覚えさせる。HD06（ばれた変装は全員に共有）は例外としてそのまま。
   変わるファイル：`app/src/incidents.ts`、`app/src/engine/trace.ts`（情報源の記録）、新しいファイル（例：`app/src/engine/npc-memory.ts`）。

- 新しい決めが要る（重さの順と、古くなる時間）。HD06・HD09 は変えない。
- 担当の目安：incidents（事件の担当・引き継ぎと同じ所）。

---

## 6. 故障への反応と復旧（C13 C14、07-12 07-17）

**調べたこと**

- 配電盤などを壊す（妨害する）と、近くの人が見に来る。例：Marrakesh で配電盤を壊すと占い師が見に行く（Gamepressure Marrakesh 攻略 https://www.gamepressure.com/hitman/murdering-matthieu-mendola/z596bd 、抜粋）。
- 電気が戻ると人を引き寄せる例：Berlin で配電盤にヒューズを入れると明かりがつき、その明かりに対象が寄って来る（Gamepur Berlin 攻略 https://www.gamepur.com/guides/how-to-find-the-fuse-cell-to-complete-the-crane-trauma-challenge-in-berlin-in-hitman-3 、抜粋）。
- 壊した設備に人を寄せて事故にする（水たまり＋照明の妨害で感電など）のは、多くの舞台で使われる形（Gamepur Dartmoor 攻略 https://gamepur.com/guides/how-to-complete-the-danger-danger-challenge-in-hitman-3-dartmoor-garden-show 、抜粋）。
- **未確認**：「誰かが修理して元に戻す」決まった流れは見つからなかった。見つかったのは「見に来る」までで、修理役が来て再び動く例は確かめられなかった。演出だけの故障と仕掛けの故障を分ける公式の説明も見つからなかった。

**CLEAN HANDS に入れる案**

1. 故障を「見に来る」までを共通にする：設備が止まると、その設備の担当（舞台データで指定。いなければ近い職員）が行って調べる。修理はしない（HITMAN で確かめられたのはここまで）。見に来る人が事故の対象になれる。
   変わるファイル：`app/src/devices.ts`（故障の状態）、`app/src/chores.ts`（調べに行く仕事）、`app/src/engine/data-script.ts`（担当の指定）。
2. 1 に加えて CLEAN HANDS 独自に「修理」を足す：担当が工具を持って行き、一定時間の作業で再作動。HITMAN で確かめられない部分なので、台帳では「利用者に聞く」。
   変わるファイル：`app/src/devices.ts`、`app/src/chores.ts`、モーションは `app/src/schedule-motion.ts`。

- 新しい決めが要る（修理を作るか）。停電の影響範囲（07-11）は「配置・仕様待ち」の行なので触れない。
- 担当の目安：world（設備・清掃の共通処理）＋ motion（作業の動き）。

---

## 7. 誘導・招待と会話（D10 D11、09-09 09-16）

**調べたこと**

- Mission Stories（チャンス）では、対象や主な人物との長い会話の中で、47 が協力者・弁護士・執事などのふりをして対象を連れ出す（TV Tropes Hitman 3 、抜粋）。
- 一般の誘導は会話でなく、物や音で行う：コイン、落としたケース、見つかりかけ（立入違反中に見る人がその場所へ来る。その区域を見破る人の時だけ）（speedrun.com Hitman 2 「Lures」、抜粋。本文は 403）。
- 人を人気のない所へ誘って服を奪うのは、シリーズ全体で使われる形（Gamepressure Bangkok など、抜粋）。
- **未確認**：一般の NPC と自由に話す・選択肢を選ぶ仕組み。WoA では、決まった人物・決まった場面の会話（チャンスに付くもの）しか見つからなかった。

**CLEAN HANDS に入れる案**

1. 会話と誘導は今の台本（`engine/data-script.ts`）のチャンスとしてだけ作る。「話しかける→ついて来る→目的地」を台本の部品にし、舞台ごとにデータで書く（D10・D11）。一般の NPC との自由な会話は作らない。
   変わるファイル：`app/src/engine/data-script.ts`、`app/src/engine/script.ts`、`app/src/dialogue.ts`、舞台のデータ（`app/src/data/club-dialogue.json`、`club-chances.json`）。
2. 1 に加えて、汎用の誘導（物を落とす・見つかりかける）を事件の仕組みに入れる：見た人が「最後に見た場所」へ来る。会話は使わない。
   変わるファイル：`app/src/ai.ts`（足す形）、`app/src/incidents.ts`。

- 台本の追加とは別（ROADMAP2 のとおり）。採用する会話の範囲は舞台ごとに決める。
- 担当の目安：crowd（会話・予定・仕事）。

---

## 8. 任意の移動と遮蔽（02-07 02-11 02-12 02-15）

**調べたこと**

- 遮蔽：壁や車の近くで遮蔽に入り、表示が出た時に別の遮蔽へ移る・乗り越える。[MAN]
- 遮蔽の外では、低い壁・はしご・縁に近づいて、よじ登る・登る・ぶら下がる。[MAN]。窓を通る・手すりを越えるのは同じ「身のこなし」の操作（Gamepressure Hitman 3 操作 https://www.gamepressure.com/hitman-iii/controls-keybinds/zfe109 ）。
- 縁はよじ登って横へ伝い歩きでき、警備のいる所を避ける道になる（ludo.guide の攻略、抜粋）。縁にぶら下がると大きい物は持てない（Hitman Forum の投稿、抜粋）。
- 隠れ場所：ロッカー・洗濯かごに入る。中から覗け、出る時は外を確かめてから。体は1つの場所に2つまで（自分を含む）。[MAN]
- **未確認**：どこでも縁をつかめるのか、作り手が置いた所だけか。マニュアルは「表示が出た時」と書くので決まった所だけと思われるが、はっきり書いた資料はない。遮蔽の角を回る操作の細かい決まりも見つからなかった。

**CLEAN HANDS に入れる案**

1. 乗り越え・縁・遮蔽・隠れ場所はどれも「舞台に置いた点でだけ」使える形にする（表示が出た時だけ）。今のはしご・登攀と同じ作り。縁の上では大きい物を持てない。隠れ場所はプレイヤーと体を合わせて2つまで。
   変わるファイル：`app/src/cover-spots.ts`（遮蔽の間の移動）、`app/src/traversal-pose.ts` / `app/src/labs/traversal-preview.ts`（乗り越え・縁）、`app/src/combat.ts`（隠れ場所）、置き場所は舞台のレイアウト JSON。
2. 遮蔽だけ先に詰める（02-12 は P0）：壁沿いの移動と、隣の遮蔽への移動。縁・乗り越えは後。
   変わるファイル：`app/src/cover-spots.ts`、`app/src/locomotion.ts`。

- 担当の目安：motion（動き）＋ world（置き場所と経路）。

---

## 9. カメラと探索情報（03-02 03-05 03-12 11-05）

**調べたこと**

- 肩の切り替え：WoA では最初は切ってあり、設定のゲームプレイ→全般で入れる（[P2205] で移動）。押すと左右の肩が入れ替わる。構えている時だけ効き、普段は右肩（Gamepur https://gamepur.com/guides/how-to-shoulder-swap-in-hitman-3 、抜粋）。目的は狙いやすさ（壁の左側から撃つなど）。
- Instinct：押している間、使える物が黄色、一般の人が白い縁、怪しんでいる人に白い点、違法行為の目撃者が橙、対象が赤（どの距離でも見える）。[MAN]
- Instinct は WoA では何度でも使える。Master 難易度では監視カメラの見える範囲を Instinct でしか見られない（Hitman Wiki「Instinct Mode」 https://hitman.fandom.com/wiki/Instinct_Mode 、抜粋。**作品の区別は未確認**）。
- 押す／切り替えの選択：Instinct と弾込めの長押しと短押しを入れ替える設定（[P2210]）。ほかに4つの操作を長押しか切り替えにできる（同、項目名は未確認）。
- 怪しんでいる人の上の印と、怪しさが増す時の白い矢印（画面の端の向き）は [MAN] にある。
- Elusive Target では赤い縁・ミニマップ・地図の印を消す。[ET]
- **未確認**：画面外の目的物の印（03-05）の決まり（いつ・どこに出るか、難易度で変わるか）。

**CLEAN HANDS に入れる案**

1. UI ラボで、Instinct 相当の表示を「長押しの間だけ」「色の役割（使える物／一般の人／怪しむ人／目撃者／対象）」で作り、ゲームには入れずに報告する。色そのものは CLEAN HANDS の色にする（HD02）。肩切替は構えている時だけ、設定で入れる形。
   変わるファイル：`app/src/labs/ui-lab.ts`、`app/src/detection-view.ts`（表示の元になる情報）、`app/src/camera.ts`（肩切替）。
2. 画面外の案内は「怪しさが増している人の方向」だけにし、目的物の印は作らない（資料で確かめられた範囲に絞る）。
   変わるファイル：`app/src/labs/ui-lab.ts`、`app/src/hud-hitman.ts`（ラボで使う部品だけ）。

- ゲームの画面は変えない（ラボまで）。キーは HD03 のとおり CLEAN HANDS の割り当て。
- 担当の目安：ui。

---

## 10. コントローラー・支援機能（03-09 11-18）

**調べたこと**

- PC 版はキーボードとマウス、または左右スティックのゲームパッドで遊べる。キーの割り当ては変えられる。[MAN]
- PC で Xbox コントローラー（Bluetooth）と PS5 DualSense（USB、Steam なら無線）が使える。DualSense のアダプティブトリガーは PC では使えない。[P2205]
- 2026-08 の更新で、Steam Deck と Big Picture で外部コントローラーがランチャーと設定で使えるようになった。トラックパッドとスティックがどのパッドの配置でも正しく動く。[P2608]
- 支援機能：モノラル音声、字幕の背景（濃さを変えられる）[P2205]。字幕の文字の大きさの上限を 48 に上げた（IOI 8 月のパッチ、年は未確認）。4つの操作を長押し／切り替えにできる、Instinct と弾込めの押し方を入れ替えられる [P2210]。
- ゲームパッドのボタンを自由に割り当て直せるかは **未確認**（Family Gaming Database は「パッドは変えられない」としているが、本文は 403 で読めず、抜粋のみ）。
- 利用者からの要望として、連打や QTE を使わない設定、Windows の読み上げへの対応が挙がっている（Hitman Forum https://www.hitmanforum.com/t/hitman-3-accessibility-options/4227 ）。HITMAN にあるかは未確認。
- ブラウザでの入力：HITMAN の資料ではない。ブラウザは Gamepad API（`navigator.getGamepads()`）でパッドを読める。今の `app/src` にはその呼び出しが無い。

**CLEAN HANDS に入れる案**

1. 支援機能を先に（コントローラーより軽い）：字幕の大きさと背景の濃さ、長押し／切り替えの選択（構え・Instinct 相当・しゃがみなど）を設定に足す。設定画面は UI ラボで作る。HD14 の F→X→F のような連続入力には、ゆるめる設定の案を付ける。
   変わるファイル：`app/src/controls.ts`（押し方の選択）、`app/src/dialogue.ts`（字幕）、`app/src/labs/ui-lab.ts`（設定画面）。
2. ゲームパッドを足す：Gamepad API の標準配置だけを対象（Xbox 系と DualSense）。割り当ては固定の1通りから始める（HD03 のキーと同じ「1つのボタンに1つの操作」）。iPad の画面のタッチ入力（`touch.ts`）とは分ける。
   変わるファイル：新しいファイル（例：`app/src/gamepad.ts`）、`app/src/controls.ts`。

- 新しい決めが要る（対応機器と製品上の範囲。ROADMAP2 のとおり別途決める）。
- 担当の目安：ui（設定と表示）＋ 新しい担当（入力。ゲーム基盤と検証に近い）。

---

## 11. 専用ゲームモード（14-08 14-09 14-10 14-11 14-12 14-13 14-15）

採用と提供範囲は別途決める（ROADMAP2）ので、ここはルールの説明だけ。

| ID | モード | ルール（調べたこと） | 出典 |
|---|---|---|---|
| 14-08 | Contracts 作成 | 好きな舞台で、対象と倒し方を選び、実際に遊びながら作る。2016 では対象に印を付ける（PC は Ctrl＋クリック）。使った倒し方と服が、任意の目標になる。対象の数の上限は **未確認**（Absolution の記事では3人、別の記事では5人と食い違う）。 | [MODES]、[MAN] |
| 14-09 | Contracts 検索・共有 | 検索の道具で探せる。IOI が選んだ「Featured」を全員が遊べる。契約 ID を入れて探せる（「Contract Lookup」）。順位表で友だちと点を競う。 | [MODES]、Kosgames https://kosgames.com/hitman-3-custom-contracts-guide-24463/ |
| 14-10 | Escalations | 5段階。段階ごとに変装の制限、監視カメラの追加などの「条件」が増え、前の段階の条件も残る（GameSpot の記事）。例：対象を倒すと 60 秒の時計が始まり、次を倒すと戻る、切れたら失敗。段階は何度でも遊べる。失敗した時に段階の最初へ戻るかは **未確認**。 | [MODES]、PC Gamer https://pcgamer.com/hitman-has-two-new-escalations-to-attempt 、Gamepur Baskerville Barney 攻略 |
| 14-11 | Elusive Target | 期間限定（設計当初は 48 時間）。挑戦は1回きりで、成功も失敗も取り消せない。対象を倒し始める・目標を果たし始めるまではやり直せる。対象の赤い縁・ミニマップ・地図の印は出ない（写真と説明だけ）。死ぬと失敗。セーブは使えない。 | [ET]、[MODES]、[MAN] |
| 14-12 | Elusive Target Arcade | Elusive Target を続けて何件も倒す。件ごとに条件が足される。途中で失敗すると 12 時間遊べなくなり、最初からやり直し（対象ごとに閉じるという報告もあり、**食い違い**）。 | [MODES]、Gamepur、GamesRadar https://www.gamesradar.com/hitman-3-arcade-contracts-will-be-tweaked-to-avoid-railroading-and-instant-failure-states |
| 14-13 | Freelancer | 1人用の roguelike。隠れ家から出て、犯罪組織の任務を順に片付ける。任務の後は隠れ家で補給・準備。最後に残した舞台で首領を追い詰め、正体を暴いて倒すと完了。持ち出して持ち帰らなかった装備は失う。金庫などで得る通貨で武器・道具を買う。セーブなしの一発勝負（Wikipedia）。隠れ家は熟練度で広がる。 | [MODES]、Wikipedia Hitman 3 https://en.wikipedia.org/wiki/Hitman_3 、GamesRadar https://gamesradar.com/hitman-3-freelancer-is-a-roguelike-inspired-mode-with-new-campaigns-and-a-customizable-safehouse 、Shacknews レビュー |
| 14-15 | Sniper Assassin | 専用の舞台で、決まった狙撃位置から対象と警備を倒す。警報を鳴らさないこと。15 分の時間制限（Wikipedia）。チャレンジを果たすと点の倍率（永続）が上がり、銃が強くなる。弾の種類で届きにくい対象を倒せる。Silent Assassin で最終点が2倍。2人協力は Hitman 2 にあったが、サーバーは止まった（1人では遊べる）。 | [MODES]、Wikipedia Hitman 2 https://en.wikipedia.org/wiki/Hitman_2_(2018_video_game) |

**CLEAN HANDS で使える土台（ルールの説明の範囲）**

- Escalations と Elusive Target は、1つの任務に「条件」を足す形で、今の任務・採点（`app/src/mission.ts`、`app/src/score.ts`、`app/src/data/club-mission.json`）の上に乗る。Contracts・Arcade・Freelancer は保存・オンライン・永続進行が要り、「配置・仕様待ち」の「セーブ・解放・永続進行」「オンライン機能」の行と重なる。
- 担当の目安：新しい担当（モード）。採用するなら、保存と永続進行の決めが先。

---

## 出典が見つからず保留にした所

| 行 | 保留にしたこと |
|---|---|
| 1 死亡者の回収 | 袋詰めまでの時間・人数・運ぶ途中の再発見。Wiki の本文を取れず、抜粋だけ。 |
| 2 落とし物と所有権 | 持ち主の物を取った時の「盗み」の反応、NPC どうしの受け渡し。どちらも資料なし。 |
| 3 立入違反の同行誘導 | 同行中に逆らった・離れた時の分岐と時間。 |
| 4 職務行動と溶け込み | 服ごとの合法な行為の全一覧。 |
| 5 事件の優先順位と記憶 | 性質の違う事件の優先の表、情報が古くなる時間、設備の状態を誰が知るか。 |
| 6 故障への反応と復旧 | 修理して再び動かす流れ（全行のうち、いちばん根拠が薄い）。 |
| 7 誘導・招待と会話 | 一般の NPC との自由な会話・選択肢。 |
| 8 任意の移動と遮蔽 | 縁をどこでもつかめるか、遮蔽の角の決まり。 |
| 9 カメラと探索情報 | 画面外の目的物の印の決まり。 |
| 10 コントローラー・支援機能 | パッドのボタンの割り当て直し、字幕の大きさの更新の年。 |
| 11 専用ゲームモード | Contracts の対象数の上限、Escalation の失敗後の戻り先、Arcade の閉じる単位（食い違い）。 |
