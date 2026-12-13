# mywant-bio-body-plugin

口から細胞まで。ご飯のタンパク質が体のタンパク質とエネルギーになるまでを、8 つの want と 4 つの Thing でたどる MyWant の custom。

| want（型） | すること | 受け取るもの |
| --- | --- | --- |
| 口 `bio_mouth` | ご飯を噛んで食塊に。タンパク質はまだ分解されない | （自分で食べ始める。restart でもう一口） |
| 食道 `bio_esophagus` | 食塊を胃へ送る | 口/output |
| 胃 `bio_stomach` | 胃液のペプシンで分解を始める（結合の約1割。まだ大きなポリペプチド） | 食道/output・胃液 |
| 小腸 `bio_small_intestine` | 膵液と小腸の壁の酵素でアミノ酸まで分解して吸収。一部は小腸が自分で使う。残りは大腸へ（residue） | 胃/output・膵液 |
| 大腸 `bio_large_intestine` | 残りを腸内細菌が発酵、水分を回収 | 小腸/residue |
| 肝臓 `bio_liver` | 門脈で届いたアミノ酸の多くを取り込み（タンパク質・ブドウ糖づくり）、残りを血液へ | 小腸/output |
| 血管 `bio_blood_vessel` | 血液で全身の細胞へ運ぶ | 肝臓/output |
| 細胞 `bio_cell` | 多くでタンパク質を作り、余った分を燃やしてエネルギーに | 血管/output |

Thing: ご飯（food）、胃液・膵液（digestive_juice）、血液（blood）。

## 割合（目安）

`types/organ.py` の定数。見た目を決めるための目安で、食べ物や体の状態で変わる。

| 定数 | 値 | 出典での幅 |
| --- | --- | --- |
| `STOMACH_BONDS_CUT` | 10% | ペプシンが切るのはペプチド結合の約1割 |
| `DIGESTIBILITY` | 94% | 仮の値（ふつう大腸に届くタンパク質はわずか） |
| `GUT_USE` | 40% | 吸収したアミノ酸の 30〜50% を小腸が使う |
| `LIVER_UPTAKE` | 65% | 門脈のアミノ酸の 60〜70% を肝臓が取り込む |
| `CELL_BUILD` | 80% | 仮の値（主な使い道はタンパク質づくり、燃やすのは余った分） |

出典:
- NYU, Protein Digestion & Amino Acid Absorption — https://education.med.nyu.edu/mbm/aminoAcids/digestionAbsorption.shtml
- NYU, Amino Acid Nitrogen — https://education.med.nyu.edu/mbm/aminoAcids/nitrogen.shtml
- LibreTexts, Protein Uptake, Absorption, Transport and Liver Uptake — https://med.libretexts.org/Bookshelves/Nutrition/Intermediate_Nutrition_(Lindshield)/04%3A_Macronutrient_Uptake_Absorption_and_Transport/4.06%3A_Protein_Uptake_Absorption_Transport_and_Liver_Uptake
- LibreTexts, Digestion of Proteins — https://chem.libretexts.org/Bookshelves/Introductory_Chemistry/Fundamentals_of_General_Organic_and_Biological_Chemistry_(LibreTexts)/25%3A_Protein_and_Amino_Acid_Metabolism/25.01%3A_Digestion_of_Proteins
- PubMed 18577772 — https://pubmed.ncbi.nlm.nih.gov/18577772/

## しくみ

- 流れるのは「ひと口」`{batch, g, form}`。各臓器は前の臓器の `output` を `imports`（`want:<名前>/output`）で `input` に受け取り、batch が変わったら `seconds` 秒かけて処理して自分の `output` を出す。処理は `types/organ.py`、各型の inline monitor が 5 秒ごとに呼ぶ。
- タイルの数字は `readout`（5 文字まで）、したことは `summary`。
- 盤面の線は星座 `bio-body`（本流）、`bio-body-胃液`、`bio-body-膵液`、`bio-body-大腸`。線の順は各メンバーのラベル `constellation/<星座>=00010…`。

## 入れ方

1. `~/.mywant/datatypes.yaml` に Thing の種類を足して、サーバーを再起動する:
   ```yaml
   food:            { key: foods,            icon: Soup,         color: "#b8862c", base_type: string }
   digestive_juice: { key: digestive_juices, icon: FlaskConical, color: "#2f8483", base_type: string }
   blood:           { key: bloods,           icon: Droplet,      color: "#a3202d", base_type: string }
   ```
2. `git clone https://github.com/onelittlenightmusic/mywant-bio-body-plugin && mywant custom install ./mywant-bio-body-plugin`
3. `./setup.sh` — Thing・want・星座を盤面（x 29〜41, y 0〜10）に置く。

   または、いまの盤面を書き出したもの（`board/export/`）から戻す。id も配置も書き出したときのまま:
   ```sh
   mywant things import -f board/export/things.yaml
   mywant wants  import -f board/export/wants.yaml
   mywant const  import -f board/export/constellations.yaml
   ```
   同じ want がすでにある盤面では、先に消してから入れる。

### 書き出し直す

盤面を変えたら、bio-body の分だけ書き出して `board/export/` を置き換える:
```sh
mywant things export ご飯 胃液 膵液 血液 -o board/export/things.yaml
mywant const export bio-body bio-body-胃液 bio-body-膵液 bio-body-大腸 -o board/export/constellations.yaml
mywant wants export -o /tmp/all.yaml   # 全部の want が出るので、ラベル bio-body: "true" のものだけ残す
```

もう一口: `mywant wants restart 口`
