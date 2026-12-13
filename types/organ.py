"""bio-body の臓器ひとつぶんの処理。

各 want type（bio_mouth, bio_stomach, …）の inline monitor が数秒ごとに
`organ.run("<臓器>")` を呼ぶ。monitor は want の current 状態を
MYWANT_CURRENT_FILE で受け取り、変えたい値を current_updates で返す。

流れるものは「ひと口ぶん」の dict:
    {"batch": "153012", "g": 3.6, "form": "アミノ酸"}
batch は口で食べ始めたときに決まり、下流はそれが変わったときだけ処理し直す。
上流の output は imports（"want:<名前>/output"）で、この want の input に入る。

処理には seconds 秒かかり、そのあいだ progress が 0 → 100 に進む。
100 になったところで output を出す。
"""
import json
import os
import time

# 割合は見た目を決めるための目安（README の出典）。
DIGESTIBILITY = 0.94    # 小腸で吸収される割合（残りは大腸へ）
GUT_USE = 0.40          # 吸収したアミノ酸のうち、小腸が自分のタンパク質づくりに使う割合（30〜50%）
LIVER_UPTAKE = 0.65     # 門脈で届いたアミノ酸のうち、肝臓が取り込む割合（60〜70%）
CELL_BUILD = 0.80       # 細胞に届いたアミノ酸のうち、タンパク質づくりに使う割合（残りが燃やされる）
KCAL_PER_G = 4.0        # アミノ酸 1g を燃やしたときのエネルギー
STOMACH_BONDS_CUT = 10  # 胃のペプシンが切るペプチド結合の割合（%）


def _num(v, default=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def _fit(value, unit=""):
    """タイルの読み（5 文字まで）に収まる書き方。大きくなるほど小数を落とす。"""
    for digits in (2, 1, 0):
        text = f"{round(value, digits):g}{unit}"
        if len(text) <= 5:
            return text
    return f"{round(value):d}"


def _input(kind, cur, updates):
    """この臓器に入ってきたもの。口は自分で食べ始める。"""
    if kind == "mouth":
        batch = cur.get("meal_batch") or ""
        if not batch:
            batch = time.strftime("%H%M%S")
            updates["meal_batch"] = batch
        return {"batch": batch, "g": _num(cur.get("protein_g"), 3.8), "form": "タンパク質"}
    inp = cur.get("input")
    return inp if isinstance(inp, dict) and inp.get("batch") else None


def _outputs(kind, cur, inp):
    """処理が終わったときに書く値。"""
    batch, g = inp["batch"], _num(inp.get("g"))
    r = lambda v: round(v, 2)
    out_g, extra, summary = g, {}, ""
    form = inp.get("form", "")

    if kind == "mouth":
        form = "食塊"
        summary = f"ご飯を噛み砕いて食塊に（タンパク質 {g:g}g、口ではまだ分解されない）"
    elif kind == "esophagus":
        summary = f"食塊を胃へ送った（タンパク質 {g:g}g）"
    elif kind == "stomach":
        form = "ポリペプチド"
        summary = (f"胃液のペプシンでタンパク質 {g:g}g を切り始めた"
                   f"（結合の約{STOMACH_BONDS_CUT}%、まだ大きなポリペプチド）")
    elif kind == "small_intestine":
        absorbed = r(g * DIGESTIBILITY)
        gut_used = r(absorbed * GUT_USE)
        out_g = r(absorbed - gut_used)
        form = "アミノ酸"
        extra = {"absorbed_g": absorbed, "gut_used_g": gut_used,
                 "residue": {"batch": batch, "g": r(g - absorbed), "form": "残り"}}
        summary = (f"{cur.get('juice') or '膵液'}と小腸の酵素でアミノ酸にし {absorbed:g}g を吸収。"
                   f"小腸が {gut_used:g}g を使い、門脈で肝臓へ {out_g:g}g")
    elif kind == "large_intestine":
        form = "便"
        summary = f"残り {g:g}g を腸内細菌が発酵。水分を回収した"
    elif kind == "liver":
        used = r(g * LIVER_UPTAKE)
        out_g = r(g - used)
        extra = {"liver_used_g": used}
        summary = (f"アミノ酸 {g:g}g のうち {used:g}g を肝臓で使い（タンパク質・ブドウ糖づくり）、"
                   f"{out_g:g}g を{cur.get('blood') or '血液'}へ")
    elif kind == "blood_vessel":
        summary = f"{cur.get('blood') or '血液'}がアミノ酸 {g:g}g を全身の細胞へ運んだ"
    elif kind == "cell":
        built = r(g * CELL_BUILD)
        kcal = round((g - built) * KCAL_PER_G, 2)
        out_g, form = built, "タンパク質"
        extra = {"protein_built_g": built, "energy_kcal": kcal}
        summary = f"アミノ酸 {g:g}g のうち {built:g}g でタンパク質を作り、余った {r(g - built):g}g を燃やした（{kcal:g} kcal）"

    out = {"batch": batch, "g": out_g, "form": form}
    if kind in ("liver", "blood_vessel"):
        out["carrier"] = cur.get("blood") or "血液"
    if kind == "cell":
        out["kcal"] = extra["energy_kcal"]
    return {"out_g": out_g, "output": out, "readout": _fit(out_g, "g"), "summary": summary, **extra}


def step(kind, cur, now):
    """current 状態から、書き換える値を返す（テストしやすいように純粋に）。"""
    updates = {}
    inp = _input(kind, cur, updates)
    if inp is None:
        if cur.get("phase") != "待っている" and not cur.get("output"):
            updates["phase"] = "待っている"
        return updates

    seconds = max(1.0, _num(cur.get("seconds"), 10))
    if inp["batch"] != cur.get("started_batch"):
        started = now
        updates.update(started_batch=inp["batch"], started_at=started,
                       in_g=round(_num(inp.get("g")), 2), progress=0, phase="処理中")
    else:
        started = _num(cur.get("started_at"), now)

    progress = min(100, int((now - started) / seconds * 100))
    if progress != cur.get("progress"):
        updates["progress"] = progress
    if progress >= 100:
        if (cur.get("output") or {}).get("batch") != inp["batch"]:
            updates.update(_outputs(kind, cur, inp))
        if cur.get("phase") != "済み":
            updates["phase"] = "済み"
    return updates


def run(kind):
    with open(os.environ["MYWANT_CURRENT_FILE"]) as f:
        cur = json.load(f)
    print(json.dumps({"current_updates": step(kind, cur, time.time()), "should_stop": False},
                     ensure_ascii=False))
