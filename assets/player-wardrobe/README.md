# CLEAN HANDS 主人公ワードローブ

キャラクリ画面用の主人公モデル。`character-revision`（Astra制作）の共通22骨リグ・主人公の頭部と顔・髪型の生成関数をそのまま再利用し、1つのGLBに全バリエーションを別メッシュとして収めています。ゲーム側は表示するメッシュの切り替えとシェイプキーの値だけで見た目を変えます。

- `models/player_wardrobe.glb`：Body / Face / Glasses / Outfit_suit + Details_suit（従来の黒スーツ）/ Outfit_tie + Details_tie（新規：グレースーツ、白シャツ、襟、3つボタン）/ Tie_red・Tie_black / Hair_*（8種）。
- `blends/player_wardrobe.blend`：編集用。開いた状態は従来の主人公の姿。
- `source/build_player_wardrobe.py`：`blender -b --python source/build_player_wardrobe.py` で再生成。character-revision のファイルは書き換えない（出力先をこのフォルダへ切り替えて import）。

## 追加したもの
- **ネクタイのあるスーツ**：グレーの上下、白シャツの胸元を深く、襟、ボタン3つ。ネクタイは結び目＋5段の帯で、上着とシャツの実際の表面にレイを当てて6mm手前に置く（シャツの折れに沿って沈まない）。色は赤系（クリムゾン c22f21）と黒系（オニキス 2b2e35）の2本。
- **眉の角度のアセット化**：Face に `brow_sharp`（眉頭を下げる、1で約20°）と `brow_soft`（眉頭を上げる）のシェイプキーを追加。既存の calm / curious / alert と重ねて使える。
- **髪型**：既存の流し・七三・短髪・ボブ（character-revision）、クロップ・ポニーテール・ロング（プール客の髪。小さい頭用のポニーテールは主人公の頭幅に合わせて1.085倍）＋新規スキンヘッド（頭頂を肌色のドームで補い、髪があった時の頭の高さを保つ）。
- **眼鏡**を独立メッシュに分け、かける／かけないを選べる。

確認画像（Astraの髪型レンダーと同じCycles＋3灯）：`renders/`、`contact-sheet.jpg`、ネクタイ接写 `tie-closeup.jpg`。GLBは character-revision の normalize_skin_roots で skin の親を整えています。
