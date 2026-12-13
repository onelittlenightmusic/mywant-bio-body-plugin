#!/bin/sh
# bio-body の盤面を置く: Thing（ご飯・胃液・血液）、8 つの臓器の want、星座（線）。
# 先に `mywant custom install <このフォルダ>` で型を入れておく。
# Thing の種類（food / digestive_juice / blood）は ~/.mywant/datatypes.yaml に足す
# （サーバーは起動時に読むので、足したら再起動する）。
#
#   ./setup.sh            盤面に置く
#   MYWANT=path/to/mywant ./setup.sh
set -eu
MYWANT=${MYWANT:-mywant}
HERE=$(cd "$(dirname "$0")" && pwd)
API=${MYWANT_API:-http://localhost:8080/api/v1}

# 1. Thing（ご飯・胃液・膵液・血液）。名前のついた値で、盤面ではピンになる。置き場所はラベルで。
# 種類（subType）で作り、カタログ（その複数形のキー）::値 で指す。
thing() { # subtype catalog value x y
  # create は同じ値ならその Thing を返すだけ（`things get` は無くても 0 で終わるので使わない）
  "$MYWANT" things create "$1" "$3" >/dev/null
  "$MYWANT" things label "$2::$3" "mywant.io/canvas-x=$4" "mywant.io/canvas-y=$5" >/dev/null
}
thing food foods ご飯 30 0
thing digestive_juice digestive_juices 胃液 29 4
thing digestive_juice digestive_juices 膵液 31 7
thing blood bloods 血液 38 3

# 2. 臓器。前の臓器の output を imports で受け取る（want:<名前>/output）。
"$MYWANT" wants create -f "$HERE/board/bio-body.yaml"

# 3. 星座。盤面の線はこれが引く。本流と、胃液・膵液・大腸の脇道。
id() { # want name -> id
  curl -s "$API/wants" | python3 -c "
import json, sys
d = json.load(sys.stdin); ws = d.get('wants', d) if isinstance(d, dict) else d
print(next(w['metadata']['id'] for w in ws if w['metadata']['name'] == sys.argv[1]))" "$1"
}
MOUTH=$(id 口); ESO=$(id 食道); STOM=$(id 胃); SMALL=$(id 小腸); LARGE=$(id 大腸)
LIVER=$(id 肝臓); VESSEL=$(id 血管); CELL=$(id 細胞)

"$MYWANT" const delete bio-body bio-body-胃液 bio-body-膵液 bio-body-大腸 >/dev/null 2>&1 || true
"$MYWANT" const create bio-body --color '#9a3b3b' --label bio-body=true \
  --member foods::ご飯 --member "$MOUTH" --member "$ESO" --member "$STOM" --member "$SMALL" \
  --member "$LIVER" --member bloods::血液 --member "$VESSEL" --member "$CELL"
"$MYWANT" const create bio-body-胃液 --color '#2f8483' --label bio-body=true \
  --member digestive_juices::胃液 --member "$STOM"
"$MYWANT" const create bio-body-膵液 --color '#3d8f6e' --label bio-body=true \
  --member digestive_juices::膵液 --member "$SMALL"
"$MYWANT" const create bio-body-大腸 --color '#6f7d47' --label bio-body=true \
  --member "$SMALL" --member "$LARGE"

# 4. 線の順。星座の members は集合なので、順はメンバーそれぞれのラベル
#    constellation/<星座>=00010, 00020, … が決める（Thing も want も同じ）。
rank() { # constellation member... (want は id、Thing は catalog::値)
  c=$1; shift; i=1
  for m in "$@"; do
    r=$(printf '%05d' $((i * 10)))
    case $m in
      want-*) "$MYWANT" wants label "$m" "constellation/$c=$r" >/dev/null ;;
      *)      "$MYWANT" things label "$m" "constellation/$c=$r" >/dev/null ;;
    esac
    i=$((i + 1))
  done
}
rank bio-body foods::ご飯 "$MOUTH" "$ESO" "$STOM" "$SMALL" "$LIVER" bloods::血液 "$VESSEL" "$CELL"
rank bio-body-胃液 digestive_juices::胃液 "$STOM"
rank bio-body-膵液 digestive_juices::膵液 "$SMALL"
rank bio-body-大腸 "$SMALL" "$LARGE"

echo "bio-body を置きました。もう一口食べるには: $MYWANT wants restart 口（または盤面で口を再実行）"
