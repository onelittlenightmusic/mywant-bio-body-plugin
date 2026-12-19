// bio-body card plugin — JIT loaded from
// ~/.mywant/custom-types/mywant-bio-body-plugin/view/plugin.jsx
//
// An organ's card is what passes through it: what came in on the left, what
// it became on the right, and — when it becomes more than one thing — the
// stream splitting up and down to each. Read like a transit card: one picture
// and one number per thing, the organ's work as a single quiet word between.
//
//   · a thing is a sphere (light from the top left, shade to the bottom
//     right, as a Thing is drawn on the board); its picture says what it is,
//     so it carries no name
//   · its amount is the figure, large and heavy, with the unit small beside
//   · a branch's line is as thick as its share
//   · the stream enters from beyond the left edge and leaves beyond the
//     right, so cards laid side by side read as one stream
//
// Values are what organ.py writes: input / output {batch, g, form}, and the
// side products each organ keeps (residue, gut_used_g, liver_used_g, …).
// Nothing here moves; it changes when a mouthful has passed.
//
// window.React and window.__mywant are provided by the host app.
const React = window.React;

const W = 390, H = 143;

// The organs: their tone (type-tone-color), their work, and what they give.
// `outs(cur, inp)` → [{ e, g, share }] — e the picture, g grams (or null).
const num = (v) => (typeof v === 'number' ? v : v == null || v === '' ? NaN : Number(v));
const g1 = (v) => {
  const n = num(v);
  if (!Number.isFinite(n)) return null;
  return n >= 100 ? String(Math.round(n)) : n >= 10 ? n.toFixed(0) : n.toFixed(1);
};
const outG = (cur) => num(cur.output?.g);

// What flows, by kind: its picture and its colour. The colour is the kind's
// wherever it is — on its sphere and on the line that carries it — so one
// can follow the amino acids from the small intestine to the cells by colour.
const KIND = {
  rice:     { e: '🍚', c: '#f2c94c' },   // ご飯
  bolus:    { e: '🍙', c: '#f2994a' },   // 食塊
  peptide:  { e: '🔗', c: '#eb6fa0' },   // ポリペプチド
  amino:    { e: '🧩', c: '#3ddc97' },   // アミノ酸
  burnt:    { e: '🔥', c: '#ff6b4a' },   // 使われて燃える（小腸が使う・熱）
  residue:  { e: '🟤', c: '#b08968' },   // 残り
  stool:    { e: '💩', c: '#8b5e3c' },   // 便
  water:    { e: '💧', c: '#56ccf2' },   // 水分
  made:     { e: '🧪', c: '#a78bfa' },   // 肝臓でつくる（タンパク質・ブドウ糖）
  protein:  { e: '🧬', c: '#d68cff' },   // 体のタンパク質
};
// The kinds that flow from organ to organ are data types of the plugin
// (datatypes.yaml), so the board's roads wear the same colour: read from the
// catalog, falling back to the colours above until it has come. The others
// (what is burnt, made, recovered) leave the stream and stay the card's own.
const KIND_TYPE = { rice: 'food', bolus: 'bolus', peptide: 'peptide', amino: 'amino_acid', residue: 'residue', stool: 'stool', protein: 'body_protein' };
const TYPE_KIND = Object.fromEntries(Object.entries(KIND_TYPE).map(([k, t]) => [t, k]));
let catalog = null;
const catalogWaiters = new Set();
function useCatalogColours() {
  const [, bump] = React.useState(0);
  React.useEffect(() => {
    if (catalog) return;
    const wake = () => bump(n => n + 1);
    catalogWaiters.add(wake);
    if (catalogWaiters.size === 1) {
      fetch('/api/v1/datatypes').then(r => r.json()).then(d => {
        catalog = d?.types ?? {};
        for (const [k, t] of Object.entries(KIND_TYPE)) if (catalog[t]?.color) KIND[k] = { ...KIND[k], c: catalog[t].color };
        catalogWaiters.forEach(f => f());
        catalogWaiters.clear();
      }).catch(() => {});
    }
    return () => { catalogWaiters.delete(wake); };
  }, []);
}

const FORM_KIND = { 'タンパク質': 'rice', '食塊': 'bolus', 'ポリペプチド': 'peptide', 'アミノ酸': 'amino', '残り': 'residue', '便': 'stool' };
const kindOfForm = (form) => FORM_KIND[form] || 'bolus';
/** A flowing value's kind: its own `type` first (organ.py writes it), else its form. */
const kindOfValue = (v) => (v?.type && TYPE_KIND[v.type]) || kindOfForm(v?.form);
const INPUT_KIND = {
  bio_esophagus: 'bolus', bio_stomach: 'bolus', bio_small_intestine: 'peptide', bio_large_intestine: 'residue',
  bio_liver: 'amino', bio_blood_vessel: 'amino', bio_cell: 'amino',
};

const ORGANS = {
  bio_mouth: {
    tone: '#c4553f', verb: { ja: '噛む', en: 'chew' },
    in: (cur, params) => ({ k: 'rice', g: params.amount_g }),
    outs: (cur) => [{ k: 'bolus', g: outG(cur) }],
  },
  bio_esophagus: { tone: '#b86f35', verb: { ja: '送る', en: 'pass' }, outs: (cur) => [{ k: 'bolus', g: outG(cur) }] },
  bio_stomach: { tone: '#a0801c', verb: { ja: '切る', en: 'cut' }, outs: (cur) => [{ k: 'peptide', g: outG(cur) }] },
  bio_small_intestine: {
    tone: '#6c8a26', verb: { ja: '吸収', en: 'absorb' },
    outs: (cur) => [
      { k: 'amino', g: outG(cur) },
      { k: 'burnt', g: num(cur.gut_used_g) },
      { k: 'residue', g: num(cur.residue?.g) },
    ],
  },
  bio_large_intestine: {
    tone: '#5f6c3a', verb: { ja: '発酵', en: 'ferment' },
    outs: (cur) => [{ k: 'water', g: null, share: 1 }, { k: 'stool', g: outG(cur), share: 1 }],
  },
  bio_liver: {
    tone: '#8f3333', verb: { ja: '使う', en: 'use' },
    outs: (cur) => [{ k: 'made', g: num(cur.liver_used_g) }, { k: 'amino', g: outG(cur) }],
  },
  bio_blood_vessel: { tone: '#b33030', verb: { ja: '運ぶ', en: 'carry' }, outs: (cur) => [{ k: 'amino', g: outG(cur) }] },
  bio_cell: {
    tone: '#5a48b8', verb: { ja: '作る', en: 'build' },
    outs: (cur, inp) => [
      { k: 'protein', g: outG(cur) },
      { k: 'burnt', g: Number.isFinite(num(inp?.g)) && Number.isFinite(outG(cur)) ? num(inp.g) - outG(cur) : null },
    ],
  },
};

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const lang = () => (window.__mywant?.lang?.() || document.documentElement.lang || 'ja').startsWith('en') ? 'en' : 'ja';

function Sphere({ id, x, y, r, k, dim }) {
  return (
    <g opacity={dim ? 0.45 : 1}>
      <circle cx={x + r * 0.14} cy={y + r * 0.2} r={r} fill="rgba(0,0,0,.28)" />
      <circle cx={x} cy={y} r={r} fill={`url(#bb-sp-${id}-${k})`} />
      <circle cx={x} cy={y} r={r - 1} fill="none" stroke={KIND[k].c} strokeWidth={2} />
      <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize={r * 1.05}>{KIND[k].e}</text>
    </g>
  );
}

// A line in its kind's colour, on a thin dark edge so it holds over a picture.
function Line({ d, c, w }) {
  return (
    <>
      <path d={d} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={w + 3} strokeLinecap="butt" />
      <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="butt" />
    </>
  );
}

// The figure large and heavy, its unit small and light.
function Qty({ x, y, g, size, anchor = 'middle', halo }) {
  const v = g1(g);
  if (v == null) return null;
  const stroke = halo
    ? { paintOrder: 'stroke', stroke: halo, strokeWidth: 9, strokeLinejoin: 'round' }
    : { paintOrder: 'stroke', stroke: 'rgba(0,0,0,.4)', strokeWidth: 4, strokeLinejoin: 'round' };
  return (
    <text x={x} y={y} textAnchor={anchor} fill="#fff" style={stroke}>
      <tspan fontSize={size} fontWeight={800} letterSpacing={-0.5}>{v}</tspan>
      <tspan fontSize={size * 0.5} fontWeight={500} fill="rgba(255,255,255,.7)" dx={2}>g</tspan>
    </text>
  );
}

function Flow({ want, organ }) {
  const cur = want.state?.current ?? {};
  const params = want.spec?.params ?? {};
  const id = (want.metadata?.id || want.metadata?.name || 'x').replace(/[^a-zA-Z0-9_-]/g, '');
  const inp = organ.in ? organ.in(cur, params) : (cur.input ? { k: kindOfValue(cur.input), g: cur.input.g } : null);
  // Before anything has come, the kind it takes (from the organ before's output).
  const inK = inp?.k ?? INPUT_KIND[want.metadata?.type] ?? 'bolus';
  const passed = !!cur.output;                    // a mouthful has come through
  const outs = passed ? organ.outs(cur, cur.input) : organ.outs({}, null).map(o => ({ ...o, g: null }));
  const n = outs.length;
  const tone = organ.tone;
  const verb = organ.verb[lang()];
  // Kept clear of the card's corners: its pill top left, its star bottom right.
  const midY = 58, inX = 52, inR = 23;
  const verbEl = (x, y) => (
    <text x={x} y={y} textAnchor="middle" fontSize={20} fontWeight={500} fill="rgba(255,255,255,.7)"
      style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.35)', strokeWidth: 3, strokeLinejoin: 'round' }}>{verb}</text>
  );

  let body;
  if (n === 1) {
    const outX = W - 58;
    body = (
      <>
        <Line d={`M -10 ${midY} L ${inX} ${midY}`} c={KIND[inK].c} w={6} />
        <Line d={`M ${outX} ${midY} L ${W + 10} ${midY}`} c={KIND[outs[0].k].c} w={6} />
        {/* Where it changes: from what came in to what goes out. */}
        <path d={`M ${inX} ${midY} L ${outX} ${midY}`} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={9} />
        <path d={`M ${inX} ${midY} L ${outX} ${midY}`} fill="none" stroke={`url(#bb-ch-${id})`} strokeWidth={6} />
        {verbEl((inX + outX) / 2, midY - 14)}
        <Sphere id={id} x={inX} y={midY} r={inR} k={inK} dim={!inp} />
        <Sphere id={id} x={outX} y={midY} r={inR} k={outs[0].k} dim={!passed} />
        <Qty x={inX} y={midY + 54} g={inp?.g} size={32} />
        <Qty x={outX} y={midY + 54} g={outs[0].g} size={32} />
      </>
    );
  } else {
    const top = n > 2 ? 20 : 26, bot = n > 2 ? 98 : 92, outX = W - 24, r = n > 2 ? 12 : 15;
    const ys = outs.map((_, i) => top + (i * (bot - top)) / (n - 1));
    const shares = outs.map(o => o.share ?? (Number.isFinite(num(o.g)) ? Math.max(0, num(o.g)) : 1));
    const maxS = Math.max(...shares, 0.0001);
    const sx = 120;
    body = (
      <>
        <Line d={`M -10 ${midY} L ${sx} ${midY}`} c={KIND[inK].c} w={6} />
        {outs.map((o, i) => (
          <Line key={`l${i}`} c={KIND[o.k].c} w={Math.max(2, (shares[i] / maxS) * 6)}
            d={`M ${sx} ${midY} C ${sx + 40} ${midY}, ${sx + 26} ${ys[i]}, ${sx + 66} ${ys[i]} L ${W + 10} ${ys[i]}`} />
        ))}
        <Sphere id={id} x={inX} y={midY} r={inR} k={inK} dim={!inp} />
        <Qty x={inX} y={midY + 54} g={inp?.g} size={32} />
        {verbEl(sx - 6, midY + 30)}
        {outs.map((o, i) => (
          <React.Fragment key={`o${i}`}>
            <Sphere id={id} x={outX} y={ys[i]} r={r} k={o.k} dim={!passed} />
            <Qty x={outX - r - 10} y={ys[i] + 8} g={o.g} size={n > 2 ? 22 : 26} anchor="end" />
          </React.Fragment>
        ))}
      </>
    );
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block', overflow: 'visible' }} aria-label={verb}>
      <defs>
        {[...new Set([inK, ...outs.map(o => o.k)])].map(k => (
          <radialGradient key={k} id={`bb-sp-${id}-${k}`} cx="32%" cy="28%" r="78%">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".6" stopColor={shade(KIND[k].c, 0.75)} />
            <stop offset="1" stopColor={shade(KIND[k].c, 0.2)} />
          </radialGradient>
        ))}
        {n === 1 && (
          // In the card's units: a flat line's own box has no height to paint in.
          <linearGradient id={`bb-ch-${id}`} gradientUnits="userSpaceOnUse" x1={52} x2={W - 58} y1={0} y2={0}>
            <stop offset=".25" stopColor={KIND[inK].c} />
            <stop offset=".75" stopColor={KIND[outs[0].k].c} />
          </linearGradient>
        )}
      </defs>
      {body}
    </svg>
  );
}

function BioBodyContentSection({ want }) {
  useCatalogColours();
  const organ = ORGANS[want.metadata?.type];
  if (!organ) return null;
  return window.__mywant.createCardLayout({
    content: (
      // No background of its own: the card's own (the type's colour, and the
      // organ's picture when it has one) shows through.
      <div style={{ width: '100%', height: '100%' }}>
        <Flow want={want} organ={organ} />
      </div>
    ),
  });
}

window.__mywant.registerPlugin({
  types: Object.keys(ORGANS),
  ContentSection: BioBodyContentSection,
  hideFinalResult: true,
});
