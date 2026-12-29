/*
 * Animated version of Fig. 4: the MIVSS bottleneck (view A) and, after a
 * zoom into its core, the Interleaved Multi-input Selective Scan (view B).
 *
 * Feature maps are drawn with the real images they come from: tokens are
 * patches of the support image, the query image and the support mask.
 * Requires flowkit.js.
 */
(function () {
  'use strict';
  const K = window.FlowKit;
  if (!K) return;
  const { seg, win, bump, lerp, ease, op, attr, tf, at, scaleAbout, poly, r2, r3, colors: C } = K;

  const P = 'mv';
  const IMG = 'static/images/flow/';
  const SRC = { s: 'x_sp.jpg', q: 'x_q.jpg', m: 'g_sp.png', g: 'f_gsp.png', e: 'x_q_enh.jpg' }; // support, query, mask, mask feature, enhanced query
  const m = (b, s) => `<span class="fl-m">${b}<sub>${s}</sub></span>`;
  const ms = (b, sup, s) => `<span class="fl-m">${b}<sup>${sup}</sup>${s ? `<sub>${s}</sub>` : ''}</span>`;

  K.mount('mivss-flow', (stage) => {
    /* ------------------------------------------------------------ geometry */
    const W = 1100;
    const H = 620;

    // view A: the bottleneck
    const yG = 84;
    const yS = 232;
    const yC = 330;
    const yQ = 428;
    const BLK = { x: 548, y: 150, w: 196, h: 360 };
    const MINI = { x: 558, y: 236, w: 176 }; // where view B sits while zoomed out
    const KM = MINI.w / W;

    // view B: the interleaved multi-input selective scan
    const N = 3; // the feature map is shown as N x N patches ...
    const L = N * N;
    const VIS = 4; // ... and each sequence shows its first VIS positions, then "…"
    const TW = 24; // patch token
    const TH = 18;
    const PITCH = 26;
    const RY = [316, 362, 408, 454]; // interleaved and merge rows
    const GY = [68, 100, 132, 164]; // mask rows
    const ICON_X = 280;
    const TOK0 = 312;
    const MX0 = 838;
    const EG = TOK0 + PITCH * VIS - 4; // centre of the "…" of a mask row
    const EI = TOK0 + PITCH * 2 * VIS - 4; // ... of an interleaved row
    const EM = MX0 + PITCH * 2 * VIS - 4; // ... of an output row
    // scan orders over cells 1..9 (row-major numbering), as in the paper for a 2 x 2 map
    const ORDER = [
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      [1, 4, 7, 2, 5, 8, 3, 6, 9],
      [9, 8, 7, 6, 5, 4, 3, 2, 1],
      [9, 6, 3, 8, 5, 2, 7, 4, 1]
    ];
    const ICON = [[1, 2, 3, 4], [1, 3, 2, 4], [4, 3, 2, 1], [4, 2, 3, 1]];
    const DIRC = ['#0e9ac4', '#0e9ac4', '#ef8a00', '#ef8a00']; // forward scans / backward scans
    const col = (k) => (k - 1) % N;
    const row = (k) => Math.floor((k - 1) / N);

    // the interleaved grid: in every cell the support patch sits behind, the query patch in front
    const HERO = { x: 20, y: 296, cw: 66, ch: 50, gap: 14, tw: 50, th: 38, dx: 8, dy: 6 };
    // before that, the two features are whole pictures in the same area: support top left, query bottom right
    const BOX_S = { x: 20, y: 300, w: 108, h: 81 };
    const BOX_Q = { x: 132, y: 393, w: 108, h: 81 };
    const heroC = (k) => [HERO.x + HERO.cw / 2 + col(k) * (HERO.cw + HERO.gap), HERO.y + HERO.ch / 2 + row(k) * (HERO.ch + HERO.gap)];
    const MASK = { x: 28, y: 86, gap: 3 };
    const maskC = (k) => [MASK.x + TW / 2 + col(k) * (TW + MASK.gap), MASK.y + TH / 2 + row(k) * (TH + MASK.gap)];
    const OUT = { x: 864, y: 494, tw: 40, th: 30, gap: 5 };
    const outC = (k) => [OUT.x + OUT.tw / 2 + col(k) * (OUT.tw + OUT.gap), OUT.y + OUT.th / 2 + row(k) * (OUT.th + OUT.gap)];
    const CARD = { x: 548, y: 70, w: 230, h: 480 };
    const CX = CARD.x + CARD.w / 2;
    const CR = CARD.x + CARD.w;
    const PORT_S = 250; // height at which the mask sequence enters the block
    const NODE = { x: CX, y: 385, r: 34 };

    /* -------------------------------------------------------------- markup */
    const sym = (b, s) => `${b}<tspan class="fl-sub" dy="4">${s}</tspan>`;
    const dim = (groups, inner) => `<g data-g="${groups}">${inner}</g>`;
    const cn = (id, d, color, o) => K.conn(P, id, d, color, o);

    // Dimmed blocks are translucent, so each one gets an opaque white backing
    // that is drawn above the connectors and is never dimmed.
    const backs = [];
    const blk = (id, x, cy, w, h, label, c, sub) => {
      const y = cy - h / 2;
      backs.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#fff"/>`);
      return `<g id="${P}-b-${id}">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${C[c + 'T']}" stroke="${C[c]}" stroke-width="1.4"/>
        <rect class="fl-lit" x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${C[c + 'L']}" style="opacity:0"/>
        <text class="fl-blk" x="${x + w / 2}" y="${cy + (sub ? -1.5 : 4.5)}" text-anchor="middle">${label}</text>
        ${sub ? `<text class="fl-note" x="${x + w / 2}" y="${cy + 13}" text-anchor="middle">${sub}</text>` : ''}
      </g>`;
    };
    const relu = (id, cx, cy, c) => {
      backs.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="#fff"/>`);
      return `<g id="${P}-b-${id}">
        <circle cx="${cx}" cy="${cy}" r="15" fill="#fff" stroke="${C[c]}" stroke-width="1.4"/>
        <circle class="fl-lit" cx="${cx}" cy="${cy}" r="15" fill="${C[c + 'L']}" style="opacity:0"/>
        <path d="M${cx - 8} ${cy + 4} L${cx - 1} ${cy + 4} L${cx + 7} ${cy - 7}" fill="none" stroke="${C[c]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <text class="fl-note" x="${cx}" y="${cy + 30}" text-anchor="middle">ReLU</text>
      </g>`;
    };
    const opc = (cx, cy, kind, r = 10) => {
      backs.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff"/>`);
      const a = r * 0.5;
      const b = r * 0.6;
      const glyph =
        kind === 'x'
          ? `M${cx - a} ${cy - a} L${cx + a} ${cy + a} M${cx + a} ${cy - a} L${cx - a} ${cy + a}`
          : `M${cx - b} ${cy} H${cx + b} M${cx} ${cy - b} V${cy + b}`;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${C.ink}" stroke-width="1.4"/><path class="fl-op-g" d="${glyph}"/>`;
    };
    const ein = (id, cx, cy) => `<g id="${P}-b-${id}">
        <rect class="fl-lit" x="${cx - 25}" y="${cy - 14}" width="50" height="28" rx="14" fill="${C.purpleL}" style="opacity:0"/>
        ${opc(cx - 11, cy, 'x')}${opc(cx + 11, cy, '+')}
      </g>`;
    const plus = (id, cx, cy) => `<g id="${P}-b-${id}">
        <circle class="fl-lit" cx="${cx}" cy="${cy}" r="15" fill="${C.coralL}" style="opacity:0"/>
        ${opc(cx, cy, '+', 11)}
      </g>`;

    /** A feature map drawn with the image it comes from: one framed picture, optionally on a stack of two more maps. */
    const feat = (id, cx, cy, c, src, o = {}) => {
      const w = o.w || 54;
      const h = o.h || (w * 3) / 4;
      const n = o.stack === false ? 0 : 2;
      const x = cx - w / 2 - 2 * n;
      const y = cy - h / 2 + 2 * n;
      if (n && o.back !== false) backs.push(`<rect x="${x}" y="${y - 4 * n}" width="${w + 4 * n}" height="${h + 4 * n}" rx="5" fill="#fff"/>`);
      const behind = [2, 1]
        .slice(2 - n)
        .map((i) => `<rect x="${x + 4 * i}" y="${y - 4 * i}" width="${w}" height="${h}" rx="5" fill="${C[c + 'T']}" stroke="${C[c]}" stroke-width="1.2"/>`)
        .join('');
      return `<g id="${P}-b-${id}">
        ${behind}
        <clipPath id="${P}-fc-${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath>
        <image href="${IMG}${SRC[src]}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${P}-fc-${id})"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="none" stroke="${C[c]}" stroke-width="1.6"/>
        <rect class="fl-lit" x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="8" fill="none" stroke="${C[c]}" stroke-width="2.6" style="opacity:0"/>
      </g>`;
    };
    /** The same, for view B: the front picture sits exactly on rect r, and no backing is added to view A. */
    const featAt = (id, r, c, src) => feat(id, r.x + r.w / 2 + 4, r.y + r.h / 2 - 4, c, src, { w: r.w, h: r.h, back: false });

    /** Patch k (1..9) of source image `src`, drawn w x h and centred on the origin. */
    const tile = (src, k, w, h) =>
      `<svg x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" viewBox="${col(k)} ${row(k)} 1 1" preserveAspectRatio="none"><image href="${IMG}${SRC[src]}" width="${N}" height="${N}" preserveAspectRatio="none"/></svg>`;
    const ptok = (id, kind, src, k, w = TW, h = TH, visible = false) =>
      `<g${id ? ` id="${P}-${id}"` : ''} class="fl-pt fl-pt-${kind}"${visible ? '' : ' style="opacity:0"'}>${tile(src, k, w, h)}<rect class="fl-pt-f" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="2"/></g>`;
    const slot = (x, y, w = TW, h = TH) => `<rect class="fl-slot" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2.5"/>`;
    const dots = (x, y) => `<text class="fl-dots" x="${x}" y="${y + 3}" text-anchor="middle">…</text>`;
    const scanIcon = (cx, cy, d) => {
      const pts = ICON[d].map((k) => [cx + ((k - 1) % 2 ? 5 : -5), cy + (k > 2 ? 5 : -5)]);
      return `<rect x="${cx - 11}" y="${cy - 11}" width="22" height="22" rx="5" fill="#fff" stroke="${DIRC[d]}" stroke-width="1.3"/>
        <path d="M${pts.map((p) => p.join(' ')).join(' L')}" fill="none" stroke="${C.ink}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#${P}-arr-mini)"/>
        <circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="1.8" fill="${C.ink}"/>`;
    };
    const hid = (id, d) => `<path id="${P}-${id}" class="fl-hid" d="${d}"/>`;
    // curve that carries a mask row (ending at EG + 18, height y) into the block's x^s port
    const fanIn = (y, xEnd) => `C${EG + 82} ${y} ${CARD.x - 64} ${PORT_S} ${xEnd} ${PORT_S}`;
    // Invisible tracks for the copies that move while the S6 block reads position i.
    // Each one lifts out of its row, runs in a lane just above it, then enters the block.
    const lanes = (i) => {
      const gx = TOK0 + PITCH * i; // mask token i
      const g0 = GY[0];
      const gl = g0 - 22;
      const qx = TOK0 + PITCH * (2 * i) + PITCH / 2; // support/query pair i
      const mx = MX0 + PITCH * (2 * i) + PITCH / 2; // output pair i
      const r0 = RY[0];
      const up = r0 - 22;
      return (
        hid('pxs' + i, `M${gx} ${g0} C${gx} ${g0 - 14} ${gx + 4} ${gl} ${gx + 16} ${gl} L${EG - 2} ${gl} C${EG + 10} ${gl} ${EG + 8} ${g0} ${EG + 18} ${g0} ${fanIn(g0, CARD.x - 4)} L${CX - 42} ${PORT_S} Q${CX} ${PORT_S} ${CX} ${PORT_S + 42} L${CX} 352`) +
        hid('pxq' + i, `M${qx} ${r0} C${qx} ${r0 - 14} ${qx + 4} ${up} ${qx + 16} ${up} L${EI - 6} ${up} C${EI + 10} ${up} ${EI + 6} ${r0} ${EI + 22} ${r0} L${CARD.x + 32} ${r0} Q${CARD.x + 65} ${r0} ${CARD.x + 76} 368`) +
        hid('py' + i, `M${CX + 36} 376 C${CX + 74} 364 ${CX + 70} ${r0} ${CR - 2} ${r0} C${CR + 14} ${r0} ${CR + 10} ${up} ${CR + 26} ${up} L${mx - 16} ${up} C${mx - 4} ${up} ${mx} ${r0 - 14} ${mx} ${r0}`)
      );
    };

    /* ---- equation terms (laid out after fonts load, see layoutEq) ---- */
    const ob = (ch) => `<tspan class="fl-ob">${ch}</tspan>`;
    const up = (ch) => `<tspan class="fl-sup" dy="-6">${ch}</tspan>`;
    const dn = (ch) => `<tspan class="fl-sup" dy="4">${ch}</tspan>`;
    const upDn = (a, b) => `<tspan class="fl-sup" dy="-6">${a}</tspan><tspan class="fl-sup fl-stk" dy="10">${b}</tspan>`;
    const EQ = [
      [
        { id: 'hi', c: 'purple', t: `h${dn('i')}` },
        { t: '=' },
        { id: 'Ah', c: 'purple', bar: 1, t: `${ob('A')}<tspan dx="2">h</tspan>${dn('i−1')}` },
        { t: '+' },
        { id: 'Bq', c: 'coral', bar: 1, t: `${ob('B')}${up('q')}<tspan dy="6" dx="2">x</tspan>${upDn('q', 'i')}` },
        { t: '+' },
        { id: 'Bs', c: 'teal', bar: 1, t: `${ob('B')}${up('s')}<tspan dy="6" dx="2">x</tspan>${upDn('s', 'i')}` }
      ],
      [
        { id: 'yi', c: 'coral', t: `y${dn('i')}` },
        { t: '=' },
        { id: 'Ch', c: 'purple', t: `C<tspan dx="2">h</tspan>${dn('i')}` },
        { t: '+' },
        { id: 'Dx', c: 'coral', t: `D<tspan dx="2">x</tspan>${upDn('q', 'i')}` }
      ]
    ];
    const EQ_Y = [160, 193];
    const eqMarkup = EQ.map((line, li) =>
      line
        .map(
          (term, ti) => `<g class="fl-eq-term" data-line="${li}" data-i="${ti}"${term.id ? ` id="${P}-eq-${term.id}"` : ''}>
            ${term.id ? `<rect class="fl-eq-bg" height="27" rx="7" fill="${C[term.c + 'T']}" stroke="${C[term.c]}" style="opacity:0"/>` : ''}
            <text class="fl-mth fl-eq" y="${EQ_Y[li]}">${term.t}</text>
            ${term.bar ? '<line class="fl-eq-ob"/>' : ''}
          </g>`
        )
        .join('')
    ).join('');

    /* ------------------------------ view A: the MIVSS bottleneck ------------------------------ */
    const viewA = `
    <g id="${P}-A">
      <!-- connectors sit under the blocks, so packets pass through them -->
      ${dim('a1 a3', cn('g_main', poly([[74, yG], [646, yG], [646, 145]], 12), 'teal'))}
      ${dim('a2', cn('cor_s', 'M52 258 L52 314', 'blue') + cn('cor_q', 'M52 402 L52 346', 'coral') + cn('cor', `M79 ${yC} L103 ${yC}`, 'purple') + cn('per', poly([[195, yC], [250, yC], [250, 250]]), 'purple') + cn('sp_rep', `M74 ${yS} L222 ${yS}`, 'blue'))}
      ${dim('a3', cn('sp_main', `M278 ${yS} L543 ${yS}`, 'blue') + cn('q_lead', `M74 ${yQ} L278 ${yQ}`, 'coral', { noArrow: true }) + cn('q_main', `M278 ${yQ} L543 ${yQ}`, 'coral'))}
      ${dim('a7', cn('skip1', poly([[150, yQ], [150, 566], [862, 566], [862, 347]], 12), 'coral') + cn('post', `M747 ${yC} L1025 ${yC}`, 'coral') + cn('skip2', poly([[880, yC], [880, 540], [1002, 540], [1002, 347]], 12), 'coral') + `
        <circle cx="150" cy="${yQ}" r="3" fill="${C.slate}"/><circle cx="880" cy="${yC}" r="3" fill="${C.slate}"/>`)}

      <!--BACKS-->

      <!-- mask stream -->
      ${dim('a1', `
        ${feat('gsp', 52, yG, 'teal', 'm')}
        <text class="fl-mth" x="52" y="${yG - 32}" text-anchor="middle">${sym('g', 'sp')}</text>
        ${blk('conv1', 118, yG, 52, 40, 'Conv', 'teal')}${blk('pool1', 174, yG, 58, 40, 'Pooling', 'teal')}
        ${relu('reluG', 262, yG, 'teal')}
        ${blk('conv2', 294, yG, 52, 40, 'Conv', 'teal')}${blk('pool2', 350, yG, 58, 40, 'Pooling', 'teal')}
      `)}
      ${dim('a1 a3', `
        <text class="fl-mth" x="658" y="122">${sym('f', 'gsp')}</text>
        <g transform="translate(716 114)">${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((k) => `<g transform="translate(${(col(k) - 1) * 13} ${(row(k) - 1) * 10})" class="fl-pt fl-pt-g">${tile('g', k, 11, 8)}<rect class="fl-pt-f fl-pt-f-sm" x="-5.5" y="-4" width="11" height="8" rx="1"/></g>`)
          .join('')}</g>
      `)}

      <!-- support / query alignment -->
      ${dim('a2 a3', `${feat('fsp', 52, yS, 'blue', 's')}<text class="fl-mth" x="52" y="${yS - 32}" text-anchor="middle">${sym('f', 'sp')}</text>`)}
      ${dim('a2 a3 a7', `${feat('fq', 52, yQ, 'coral', 'q')}<text class="fl-mth" x="52" y="${yQ + 46}" text-anchor="middle">${sym('f', 'q')}</text>`)}
      ${dim('a2', `
        ${ein('ein1', 52, yC)}
        <text class="fl-mth fl-mth-sm" x="91" y="${yC - 9}" text-anchor="middle">cor</text>
        ${blk('linsm', 106, yC, 86, 46, 'Linear', 'purple', 'softmax')}
        <text class="fl-mth fl-mth-sm" x="259" y="${yC - 28}">per</text>
        <text class="fl-note" x="150" y="${yS - 9}" text-anchor="middle">repeated ×B</text>
        ${ein('ein2', 250, yS)}
      `)}

      <!-- projections -->
      ${dim('a3', `
        ${blk('linS', 300, yS, 64, 40, 'Linear', 'blue')}${blk('dwS', 370, yS, 72, 40, 'DW Conv', 'blue')}${relu('reluS', 476, yS, 'blue')}
        ${blk('linQ', 300, yQ, 64, 40, 'Linear', 'coral')}${blk('dwQ', 370, yQ, 72, 40, 'DW Conv', 'coral')}${relu('reluQ', 476, yQ, 'coral')}
      `)}

      <!-- the core block -->
      <g id="${P}-b-imiss">
        <rect id="${P}-imiss-glow" x="${BLK.x - 4}" y="${BLK.y - 4}" width="${BLK.w + 8}" height="${BLK.h + 8}" rx="24" fill="${C.amber}" filter="url(#${P}-blur)" style="opacity:0"/>
        <rect x="${BLK.x}" y="${BLK.y}" width="${BLK.w}" height="${BLK.h}" rx="20" fill="${C.amberT}" stroke="${C.amber}" stroke-width="1.6"/>
        <text class="fl-blk" x="${BLK.x + BLK.w / 2}" y="372" text-anchor="middle">Interleaved Multi-input</text>
        <text class="fl-blk" x="${BLK.x + BLK.w / 2}" y="390" text-anchor="middle">Selective Scan</text>
        <text class="fl-note" x="${BLK.x + BLK.w / 2}" y="412" text-anchor="middle">IMI-SS · shown in steps 4 to 7</text>
      </g>

      <!-- residual MLP -->
      ${dim('a7', `
        ${blk('linO', 770, yC, 62, 40, 'Linear', 'coral')}
        ${plus('plus1', 862, yC)}
        ${blk('mlp', 892, yC, 80, 96, 'MLP', 'coral', 'multilayer')}
        ${plus('plus2', 1002, yC)}
        ${feat('out', 1060, yC, 'coral', 'e')}
        <text class="fl-mth" x="1060" y="${yC - 32}" text-anchor="middle">${sym('f', 'q')}</text>
        <text class="fl-note" x="1060" y="${yC + 43}" text-anchor="middle">enhanced</text>
      `)}

      <g class="fl-legend">
        ${opc(40, 586, 'x', 7)}${opc(55, 586, '+', 7)}<text class="fl-note" x="68" y="590">Einstein summation</text>
        ${opc(196, 586, '+', 7)}<text class="fl-note" x="209" y="590">element-wise sum</text>
      </g>
    </g>`;

    /* ------------------------- view B: interleaved multi-input selective scan ------------------------- */
    const range = (n) => Array.from({ length: n }, (_, i) => i);

    const gRows = GY.map(
      (y, r) => `
        <path class="fl-thin" d="M110 116 C180 116 190 ${y} ${ICON_X - 13} ${y}"/>
        ${scanIcon(ICON_X, y, r)}
        ${range(VIS).map((j) => slot(TOK0 + PITCH * j, y)).join('')}
        ${dots(EG, y)}
        ${cn('gs' + r, `M${EG + 18} ${y} ${fanIn(y, CARD.x - 6)}`, 'teal', r ? { noArrow: true } : {})}`
    ).join('');
    const gTokens = GY.map((y, r) => range(VIS).map((j) => ptok(`g${r}${j}`, 'g', 'g', ORDER[r][j])).join('')).join('');

    const iRows = RY.map(
      (y, d) => `
        <path class="fl-thin" d="M250 ${385 + (d - 1.5) * 14} C${ICON_X - 18} ${385 + (d - 1.5) * 14} ${ICON_X - 24} ${y} ${ICON_X - 13} ${y}"/>
        ${scanIcon(ICON_X, y, d)}
        ${range(2 * VIS).map((j) => slot(TOK0 + PITCH * j, y)).join('')}
        ${dots(EI, y)}
        ${cn('in' + d, `M${EI + 10} ${y} L${CARD.x - 5} ${y}`, 'purple')}`
    ).join('');
    // visible tokens of each direction, plus (direction 1 only) the rest of the sequence, which runs on into the "…"
    const iTokens =
      RY.map((y, d) => range(2 * VIS).map((j) => ptok(`i${d}${j}`, j % 2 ? 'q' : 's', j % 2 ? 'q' : 's', ORDER[d][j >> 1])).join('')).join('') +
      range(L - VIS)
        .map((n) => ptok(`ix${n}0`, 's', 's', ORDER[0][n + VIS]) + ptok(`ix${n}1`, 'q', 'q', ORDER[0][n + VIS]))
        .join('');

    const mRows = RY.map(
      (y, d) => `
        ${cn('out' + d, `M${CR + 28} ${y} L${MX0 - 18} ${y}`, 'purple')}
        ${range(2 * VIS).map((j) => slot(MX0 + PITCH * j, y)).join('')}
        ${dots(EM, y)}
        ${scanIcon(EM + 32, y, d)}`
    ).join('');
    // outputs: for each position a dropped support slot (first VIS only) and an enhanced query patch (all positions)
    const mTokens = RY.map(
      (y, d) =>
        range(VIS).map((k) => ptok(`mg${d}${k}`, 'ghost', 's', ORDER[d][k])).join('') +
        range(L).map((k) => ptok(`mq${d}${k}`, 'q', 'e', ORDER[d][k])).join('')
    ).join('');

    const tape =
      range(5)
        .map((n) => {
          const x = CARD.x + 30 + 40 * n;
          return `${n ? `<path class="fl-thin" d="M${x - 28} 486 L${x - 13} 486" marker-end="url(#${P}-arr-mini)"/>` : ''}
          <circle cx="${x}" cy="486" r="12" fill="#fff" stroke="${C.purple}" stroke-width="1.2"/>
          <circle id="${P}-tp${n}" cx="${x}" cy="486" r="12" fill="${C.purpleL}" style="opacity:0"/>
          <text class="fl-mth fl-mth-xs" x="${x}" y="490" text-anchor="middle">h${dn(n)}</text>`;
        })
        .join('') + `<text id="${P}-tpd" class="fl-dots" x="${CARD.x + 30 + 40 * 4 + 22}" y="490" text-anchor="middle" style="opacity:.35">…</text>`;

    const legendRow = (y, kind, src, text) =>
      `<g transform="translate(${MX0 + 18} ${y})">${ptok('', kind, src, 5, 20, 15, true)}</g><text class="fl-note" x="${MX0 + 36}" y="${y + 4}">${text}</text>`;
    const fsub = (s) => `<tspan class="fl-mth fl-mth-xs">f</tspan><tspan class="fl-mth-sub" dy="3">${s}</tspan>`;

    const viewB = `
    <g id="${P}-B">
      <rect class="fl-bpanel" x="0" y="0" width="${W}" height="${H}" rx="14"/>

      <!-- mask feature: plain cross-scan -->
      ${dim('b4 b5', `
        <text class="fl-tag" x="${ICON_X - 11}" y="30" style="fill:${C.teal}">CROSS-SCAN OF THE MASK FEATURE</text>
        <text class="fl-mth fl-mth-sm" x="67" y="72" text-anchor="middle">${sym('f', 'gsp')}</text>
        ${range(L).map((n) => ptok('gm' + n, 'g', 'g', n + 1)).join('')}
        <g id="${P}-gwhole">${featAt('Bgsp', { x: 67 - 1.5 * TW, y: 116 - 1.5 * TH, w: 3 * TW, h: 3 * TH }, 'teal', 'g')}</g>
        ${gRows}
        ${gTokens}
      `)}

      <!-- support + query: interleaved cross-scan -->
      ${dim('bw b4', `
        <g id="${P}-hgrid" style="opacity:0">
          <text class="fl-note" x="133" y="284" text-anchor="middle">Interleaved feature</text>
          <rect x="58" y="487" width="15" height="11" rx="2" fill="${C.blueT}" stroke="${C.blue}" stroke-width="1.5"/>
          <text class="fl-mth fl-mth-sm" x="79" y="497">${sym('f', 'sp')}<tspan class="fl-note" dy="-4" dx="5">behind</tspan></text>
          <rect x="146" y="487" width="15" height="11" rx="2" fill="${C.coralT}" stroke="${C.coral}" stroke-width="1.5"/>
          <text class="fl-mth fl-mth-sm" x="167" y="497">${sym('f', 'q')}<tspan class="fl-note" dy="-4" dx="5">in front</tspan></text>
          ${range(L)
            .map((n) => {
              const [cx, cy] = heroC(n + 1);
              return slot(cx - HERO.dx, cy - HERO.dy, HERO.tw, HERO.th) + slot(cx + HERO.dx, cy + HERO.dy, HERO.tw, HERO.th);
            })
            .join('')}
        </g>
        ${range(L).map((n) => ptok('hs' + n, 's', 's', n + 1, HERO.tw, HERO.th) + ptok('hq' + n, 'q', 'q', n + 1, HERO.tw, HERO.th)).join('')}
        <g id="${P}-hwhole">${featAt('Bfsp', BOX_S, 'blue', 's')}${featAt('Bfq', BOX_Q, 'coral', 'q')}</g>
        <g id="${P}-hlbl">
          <text class="fl-mth" x="${BOX_S.x + BOX_S.w + 20}" y="${BOX_S.y + 36}">${sym('f', 'sp')}</text>
          <text class="fl-note" x="${BOX_S.x + BOX_S.w + 20}" y="${BOX_S.y + 54}">support feature</text>
          <text class="fl-mth" x="${BOX_Q.x - 12}" y="${BOX_Q.y + 40}" text-anchor="end">${sym('f', 'q')}</text>
          <text class="fl-note" x="${BOX_Q.x - 12}" y="${BOX_Q.y + 58}" text-anchor="end">query feature</text>
        </g>
        <g id="${P}-scan" style="opacity:0">
          ${range(N - 1).map((r) => `<line id="${P}-ret${r}" class="fl-scan-ret"/>`).join('')}
          ${range(N).map((r) => `<line id="${P}-runc${r}" class="fl-scan-c"/><line id="${P}-run${r}" class="fl-scan"/>`).join('')}
        </g>
        <rect id="${P}-cur" class="fl-cur" x="${-HERO.cw / 2 - 4}" y="${-HERO.ch / 2 - 4}" width="${HERO.cw + 8}" height="${HERO.ch + 8}" rx="9" style="opacity:0"/>
      `)}
      ${dim('b4 b5', `
        <text class="fl-tag" x="${ICON_X - 11}" y="278">INTERLEAVED CROSS-SCAN</text>
        ${iRows}
        ${iTokens}
      `)}

      <!-- multi-input S6 blocks, one per direction -->
      ${dim('b5', `
        ${[3, 2, 1].map((k) => `<rect x="${CARD.x + 8 * k}" y="${CARD.y - 8 * k}" width="${CARD.w}" height="${CARD.h}" rx="14" fill="${C.purpleT}" stroke="${C.purpleL}" stroke-width="1.2"/>`).join('')}
        <rect x="${CARD.x}" y="${CARD.y}" width="${CARD.w}" height="${CARD.h}" rx="14" fill="#f6f2fd" stroke="${C.purple}" stroke-width="1.6"/>
        <rect id="${P}-cardl" x="${CARD.x}" y="${CARD.y}" width="${CARD.w}" height="${CARD.h}" rx="14" fill="${C.purpleL}" style="opacity:0"/>
        <text class="fl-blk" x="${CARD.x + 16}" y="97">Multi-input S6 block</text>
        <text class="fl-note" x="${CARD.x + 16}" y="114">one per scan direction, in parallel</text>
        <rect x="${CARD.x + 12}" y="128" width="${CARD.w - 24}" height="82" rx="10" fill="#fff" stroke="${C.rule}"/>
        ${eqMarkup}

        ${cn('xs_in', `M${CARD.x} ${PORT_S} L${CX - 42} ${PORT_S} Q${CX} ${PORT_S} ${CX} ${PORT_S + 42} L${CX} 337`, 'teal')}
        ${cn('xq_in', `M${CARD.x} ${RY[0]} L${CARD.x + 32} ${RY[0]} Q${CARD.x + 65} ${RY[0]} ${CARD.x + 72} 363`, 'coral')}
        ${cn('y_out', `M${CX + 46} 374 C${CX + 74} 364 ${CX + 70} ${RY[0]} ${CR - 5} ${RY[0]}`, 'coral')}
        <text class="fl-mth fl-mth-sm" x="${CARD.x + 8}" y="${PORT_S - 9}">x<tspan class="fl-sup" dy="-5">s</tspan><tspan class="fl-note" dy="5" dx="6">mask patches</tspan></text>
        <text class="fl-mth fl-mth-sm" x="${CARD.x + 8}" y="${RY[0] - 10}">x<tspan class="fl-sup" dy="-5">q</tspan><tspan class="fl-note" dy="5" dx="6">patch pairs</tspan></text>
        <text class="fl-mth fl-mth-sm" x="${CR - 33}" y="${RY[0] - 9}">y</text>

        <circle id="${P}-nodeg" cx="${NODE.x}" cy="${NODE.y}" r="${NODE.r + 6}" fill="${C.purple}" filter="url(#${P}-blur)" style="opacity:0"/>
        <g id="${P}-node">
          <circle cx="${NODE.x}" cy="${NODE.y}" r="${NODE.r}" fill="${C.purpleT}" stroke="${C.purple}" stroke-width="1.8"/>
          <circle id="${P}-nodel" cx="${NODE.x}" cy="${NODE.y}" r="${NODE.r}" fill="${C.purpleL}" style="opacity:0"/>
          <circle id="${P}-noder" cx="${NODE.x}" cy="${NODE.y}" r="${NODE.r + 7}" fill="none" stroke="${C.purple}" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="0 1" transform="rotate(-90 ${NODE.x} ${NODE.y})"/>
          <text class="fl-mth fl-node-t" x="${NODE.x}" y="${NODE.y + 2}" text-anchor="middle">h<tspan id="${P}-nodei" class="fl-sub" dy="5">0</tspan></text>
          <text class="fl-note" x="${NODE.x}" y="${NODE.y + 19}" text-anchor="middle">state</text>
        </g>

        <text class="fl-note" x="${CARD.x + 16}" y="460">Hidden state along the scan</text>
        ${tape}
        <text class="fl-note" x="${CX}" y="522" text-anchor="middle">B, Δ, C come from Linear(x)</text>
        <text class="fl-note" x="${CX}" y="537" text-anchor="middle">A, D are learned embeddings</text>
      `)}

      <!-- cross-merge -->
      ${dim('b5 b6', `
        <text class="fl-tag" x="${MX0 - 12}" y="278">INTERLEAVED CROSS-MERGE</text>
        ${mRows}
      `)}
      ${dim('b6', `
        <path class="fl-thin" d="M${OUT.x + 65} 470 L${OUT.x + 65} ${OUT.y - 8}" marker-end="url(#${P}-arr-mini)"/>
        <rect id="${P}-outg" x="${OUT.x - 6}" y="${OUT.y - 6}" width="142" height="112" rx="12" fill="${C.coral}" filter="url(#${P}-blur)" style="opacity:0"/>
        ${range(L).map((n) => slot(...outC(n + 1), OUT.tw, OUT.th)).join('')}
        ${range(L).map((n) => `<g transform="translate(${outC(n + 1).join(' ')})">${ptok('oc' + n, 'q', 'e', n + 1, OUT.tw, OUT.th)}</g>`).join('')}
        <text class="fl-mth" x="${OUT.x + 146}" y="${OUT.y + 48}">${sym('f', 'q')}</text>
        <text class="fl-note" x="${OUT.x + 146}" y="${OUT.y + 66}">enhanced</text>
      `)}
      ${dim('b5 b6', mTokens)}

      <g class="fl-legend">
        <text class="fl-tag" x="${MX0 + 8}" y="60" style="fill:${C.muted}">TOKENS</text>
        ${legendRow(84, 's', 's', `support patch, from ${fsub('sp')}`)}
        ${legendRow(108, 'q', 'q', `query patch, from ${fsub('q')}`)}
        ${legendRow(132, 'g', 'g', `mask patch, from ${fsub('gsp')}`)}
        ${legendRow(156, 'ghost', 's', 'support position, dropped at merge')}
        <text class="fl-note fl-ital" x="24" y="${H - 16}">Image patches stand in for feature tokens.</text>
      </g>

      <!-- read heads and the copies that move while the S6 block reads the sequences -->
      ${range(4).map((d) => `<rect id="${P}-rh${d}" class="fl-rh" x="-28" y="-13" width="56" height="26" rx="7" style="stroke:${C.purple};opacity:0"/><rect id="${P}-rg${d}" class="fl-rh" x="-15" y="-12" width="30" height="24" rx="7" style="stroke:${C.teal};opacity:0"/>`).join('')}
      ${ptok('fs', 'g', 'g', 1)}${ptok('fq0', 's', 's', 1)}${ptok('fq1', 'q', 'q', 1)}
      ${range(VIS).map(lanes).join('')}
    </g>`;

    const backsA = backs.join('');
    stage.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Animated walk-through of the MIVSS bottleneck: the support mask is encoded, the support feature is aligned to the query, patches of both are scanned together by multi-input state-space blocks, and the result is merged back into an enhanced query feature.">
      <defs>
        ${K.defs(P)}
        <marker id="${P}-arr-mini" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1.5 L9 5 L1 8.5 Z" fill="${C.ink}"/></marker>
        ${[0, 2].map((d) => `<marker id="${P}-arr-scan${d}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1.2 L9.4 5 L1 8.8 Z" fill="${DIRC[d]}" stroke="#fff" stroke-width="0.8" stroke-linejoin="round"/></marker>`).join('')}
      </defs>
      ${viewA.replace('<!--BACKS-->', backsA)}
      ${viewB}
    </svg>`;

    /* ------------------------------------------------------------- lookups */
    const svg = stage.querySelector('svg');
    const $ = (id) => {
      const el = svg.querySelector(`#${P}-${id}`);
      if (!el) throw new Error(`flow-mivss: missing #${P}-${id}`);
      return el;
    };
    const lit = (id) => {
      const el = $('b-' + id).querySelector('.fl-lit');
      if (!el) throw new Error(`flow-mivss: #${P}-b-${id} has no .fl-lit`);
      return el;
    };
    const Aroot = $('A');
    const Broot = $('B');
    const dims = Array.from(svg.querySelectorAll('[data-g]')).map((el) => ({
      el,
      groups: el.dataset.g.split(' '),
      inB: Broot.contains(el)
    }));
    const F = new K.Flows(svg);
    const LT = new K.Lights();

    const I = range(4).map((d) => range(2 * VIS).map((j) => $(`i${d}${j}`)));
    const IX = range(L - VIS).map((n) => [$(`ix${n}0`), $(`ix${n}1`)]);
    const MG = range(4).map((d) => range(VIS).map((k) => $(`mg${d}${k}`)));
    const MQ = range(4).map((d) => range(L).map((k) => $(`mq${d}${k}`)));
    const GT = range(4).map((r) => range(VIS).map((j) => $(`g${r}${j}`)));
    const frame = (el) => el.querySelector('.fl-pt-f');
    const GM = range(L).map((n) => $('gm' + n));
    const GMF = GM.map(frame);
    const gWhole = $('gwhole');
    const hWhole = $('hwhole');
    const hLbl = $('hlbl');
    const hGrid = $('hgrid');
    const HS = range(L).map((n) => $('hs' + n));
    const HQ = range(L).map((n) => $('hq' + n));
    const HSF = HS.map(frame);
    const HQF = HQ.map(frame);
    const RH = range(4).map((d) => $('rh' + d));
    const RG = range(4).map((r) => $('rg' + r));
    const TP = range(5).map((n) => $('tp' + n));
    const tpDots = $('tpd');
    const OC = range(L).map((n) => $('oc' + n));
    const PXS = range(VIS).map((i) => $('pxs' + i));
    const PXQ = range(VIS).map((i) => $('pxq' + i));
    const PY = range(VIS).map((i) => $('py' + i));
    const FS = $('fs');
    const FQ0 = $('fq0');
    const FQ1 = $('fq1');
    const cur = $('cur');
    const scan = $('scan');
    const RUN = range(N).map((r) => [$('run' + r), $('runc' + r)]);
    const RET = range(N - 1).map((r) => $('ret' + r));
    const nodeG = $('nodeg');
    const nodeL = $('nodel');
    const nodeR = $('noder');
    const nodeI = $('nodei');
    const node = $('node');
    const outG = $('outg');
    const imissGlow = $('imiss-glow');
    const EQT = {};
    ['hi', 'Ah', 'Bq', 'Bs', 'yi', 'Ch', 'Dx'].forEach((id) => (EQT[id] = $('eq-' + id).querySelector('.fl-eq-bg')));

    const along = (path, p) => {
      if (!path.__len) path.__len = path.getTotalLength();
      return path.getPointAtLength(path.__len * p);
    };
    const setText = (el, s) => {
      if (el.__s !== s) {
        el.__s = s;
        el.textContent = s;
      }
    };
    /** Show patch k in a moving copy. */
    const setTile = (el, k) => attr(el.firstElementChild, 'viewBox', `${col(k)} ${row(k)} 1 1`);

    const PTS = ORDER.map((order) => order.map(heroC)); // the scan path over the grid, per direction

    /* ---- equation layout: needs real glyph widths, so redo it once fonts are in ---- */
    function layoutEq() {
      EQ.forEach((line, li) => {
        const terms = Array.from(svg.querySelectorAll(`.fl-eq-term[data-line="${li}"]`));
        const widths = terms.map((g) => {
          const text = g.querySelector('text');
          text.querySelectorAll('.fl-stk').forEach((ts) => ts.setAttribute('dx', r2(-ts.previousElementSibling.getComputedTextLength())));
          return text.getComputedTextLength();
        });
        const gap = 6;
        let x = CX - (widths.reduce((a, b) => a + b, 0) + gap * (terms.length - 1)) / 2;
        terms.forEach((g, i) => {
          const text = g.querySelector('text');
          text.setAttribute('x', r2(x));
          const bg = g.querySelector('.fl-eq-bg');
          if (bg) {
            bg.setAttribute('x', r2(x - 4));
            bg.setAttribute('y', EQ_Y[li] - 19);
            bg.setAttribute('width', r2(widths[i] + 8));
          }
          const bar = g.querySelector('.fl-eq-ob');
          if (bar) {
            const w = text.querySelector('.fl-ob').getComputedTextLength();
            bar.setAttribute('x1', r2(x + 2.5));
            bar.setAttribute('x2', r2(x + w + 1.5));
            bar.setAttribute('y1', EQ_Y[li] - 13.5);
            bar.setAttribute('y2', EQ_Y[li] - 13.5);
          }
          x += widths[i] + gap;
        });
      });
    }
    layoutEq();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutEq);

    /* -------------------------------------------------------------- schedule */
    const T = { mask: 0, align: 4.2, project: 9.2, weave: 12.6, scan: 17.8, s6: 25.8, merge: 34.7, mlp: 40.5 }; // step starts
    const END = 46.3;
    const DUR = 47.1;
    const ZOOM = 1.3;
    const T4 = T.weave + ZOOM; // view B is fully in
    const SPLIT = T4 + 1.0; // the two features break into patches ...
    const WEAVE = T4 + 2.0; // ... which then interleave
    const MSPLIT = T.scan + 0.1; // the mask feature is split when its scan starts
    // direction 1: the first VIS cells slowly, the rest quickly; then the other three directions quickly
    const SCAN0 = T.scan + 0.6;
    const SLOW = 0.7;
    const FAST = 0.16;
    const SCAN1 = SCAN0 + SLOW * VIS + FAST * (L - VIS) + 0.5;
    const visit = (d, k) =>
      d === 0 ? SCAN0 + (k < VIS ? SLOW * k : SLOW * VIS + FAST * (k - VIS)) : SCAN1 + 0.85 * (d - 1) + 0.085 * k;
    const P0 = T.s6 + 0.6; // the S6 block reads position i at pT(i) ...
    const PSTEP = 1.65;
    const pT = (i) => P0 + PSTEP * i;
    const PD = pT(VIS); // ... and then runs on through the rest of the sequence
    const MERGE0 = T.merge + 1.0;
    const fold = (d, k) => MERGE0 + 0.5 * d + 0.07 * k; // patch k of direction d starts folding back
    const FOLD = 0.7;

    // 1. encode the support mask
    LT.add(lit('gsp'), 0.15, T.align, { rest: 0.5 });
    F.add('g_main', 0.3, 4.3, T.align, { period: 2.6 });
    [['conv1', 0.5], ['pool1', 0.72], ['reluG', 1.05], ['conv2', 1.2], ['pool2', 1.45]].forEach(([id, a]) => {
      LT.add(lit(id), a, T.align, { peak: 0.7 });
      LT.add(lit(id), a + 1.3, T.align, { peak: 0.7 });
    });

    // 2. align the support feature to every query
    const s2 = T.align;
    LT.add(lit('fsp'), s2 + 0.1, T.project, { rest: 0.5 });
    LT.add(lit('fq'), s2 + 0.1, T.project, { rest: 0.5 });
    F.add('cor_s', s2 + 0.3, s2 + 1.4, T.project).add('cor_q', s2 + 0.3, s2 + 1.4, T.project);
    LT.add(lit('ein1'), s2 + 1.0, T.project, { peak: 0.75, rest: 0.3 });
    F.add('cor', s2 + 1.3, s2 + 2.1, T.project);
    LT.add(lit('linsm'), s2 + 1.9, T.project, { peak: 0.7 });
    F.add('per', s2 + 2.3, s2 + 3.6, T.project);
    F.add('sp_rep', s2 + 2.3, s2 + 3.6, T.project);
    LT.add(lit('ein2'), s2 + 3.3, T.project, { peak: 0.75, rest: 0.3 });

    // 3. project both streams and hand everything to the IMI-SS core
    const s3 = T.project;
    const hold3 = T.weave + 0.8;
    LT.add(lit('fsp'), s3 + 0.1, hold3, { rest: 0.5 });
    LT.add(lit('fq'), s3 + 0.1, hold3, { rest: 0.5 });
    LT.add(lit('ein2'), s3 + 0.1, hold3, { peak: 0.5, rest: 0.3 });
    F.add('q_lead', s3 + 0.1, s3 + 1.5, hold3);
    F.add('g_main', s3 + 0.7, s3 + 0.7, hold3, { dots: false });
    F.add('sp_main', s3 + 0.7, s3 + 3.2, hold3, { period: 1.6 }).add('q_main', s3 + 0.7, s3 + 3.2, hold3, { period: 1.6 });
    [['lin', 0.9], ['dw', 1.3], ['relu', 1.8]].forEach(([id, a]) => {
      LT.add(lit(id + 'S'), s3 + a, hold3, { peak: 0.7 });
      LT.add(lit(id + 'Q'), s3 + a, hold3, { peak: 0.7 });
    });

    // 4. the two features, whole, before they are split
    LT.add(lit('Bfsp'), T4 + 0.15, T4 + 0.15, { dur: 0.9, rest: 0 });
    LT.add(lit('Bfq'), T4 + 0.3, T4 + 0.3, { dur: 0.9, rest: 0 });

    // 6. multi-input S6
    const s5 = T.s6;
    range(4).forEach((r) => F.add('gs' + r, s5 + 0.2, T.merge - 0.4, T.merge, { period: 1.3 }));
    range(4).forEach((d) => F.add('in' + d, s5 + 0.2, s5 + 0.2, T.merge, { dots: false }).add('out' + d, s5 + 0.2, s5 + 0.2, T.merge + 1.0, { dots: false }));
    F.add('xs_in', s5 + 0.2, s5 + 0.2, T.merge, { dots: false });
    F.add('xq_in', s5 + 0.2, s5 + 0.2, T.merge, { dots: false });
    F.add('y_out', s5 + 0.2, s5 + 0.2, T.merge, { dots: false });
    LT.add($('cardl'), s5 + 0.1, T.merge, { peak: 0.3, rest: 0.1 });

    // 8. residual MLP
    const s7 = T.mlp;
    F.add('skip1', s7 + 0.6, s7 + 2.3, END, { period: 1.5 });
    F.add('post', s7 + 1.4, s7 + 4.7, END, { period: 1.75 });
    LT.add(lit('fq'), s7 + 0.5, END, { rest: 0.5 });
    LT.add(lit('linO'), s7 + 1.65, END, { peak: 0.7 });
    LT.add(lit('plus1'), s7 + 2.1, END, { peak: 0.8, rest: 0.35 });
    LT.add(lit('mlp'), s7 + 2.4, END, { peak: 0.7, dur: 0.8 });
    F.add('skip2', s7 + 2.15, s7 + 3.1, END, { period: 0.85 });
    LT.add(lit('plus2'), s7 + 2.95, END, { peak: 0.8, rest: 0.35 });
    LT.add(lit('out'), s7 + 3.2, END, { peak: 1, rest: 0.7, dur: 0.9 });

    /* --------------------------------------------------------------- render */
    const DIM = 0.28;
    const g = (t, a, b) => win(t, a - 0.1, b + 0.3, 0.4, 0.4);
    const FX = MINI.x / (1 - KM); // fixed point of the zoom
    const FY = MINI.y / (1 - KM);

    function renderScan(t, live) {
      // two whole features -> each splits into patches -> the patches interleave, position by position
      const split = seg(t, SPLIT, SPLIT + 0.7);
      const born = t >= SPLIT ? live : 0;
      op(hWhole, 1 - seg(t, SPLIT, SPLIT + 0.18, ease.lin) * live); // the whole picture hands over to its patches
      op(hLbl, 1 - seg(t, WEAVE, WEAVE + 0.4) * live);
      op(hGrid, seg(t, WEAVE + 0.6, WEAVE + 1.2) * live);
      const place = (el, fr, F, n, sgn) => {
        const k = n + 1;
        const [cx, cy] = heroC(k);
        const p = seg(t, WEAVE + 0.04 * n, WEAVE + 1.0 + 0.04 * n);
        const spread = 1 + 0.18 * split;
        const x0 = F.x + F.w / 2 + ((col(k) - 1) * F.w * spread) / N;
        const y0 = F.y + F.h / 2 + ((row(k) - 1) * F.h * spread) / N;
        at(el, lerp(x0, cx + sgn * HERO.dx, p), lerp(y0, cy + sgn * HERO.dy, p), lerp(F.w / N / HERO.tw, 1, p));
        op(el, born);
        op(fr, split);
      };
      for (let n = 0; n < L; n++) {
        place(HS[n], HSF[n], BOX_S, n, -1);
        place(HQ[n], HQF[n], BOX_Q, n, 1);
      }

      // the mask feature is split the same way, just before it is scanned
      const msplit = seg(t, MSPLIT, MSPLIT + 0.6);
      op(gWhole, 1 - seg(t, MSPLIT, MSPLIT + 0.18, ease.lin) * live);
      for (let n = 0; n < L; n++) {
        const k = n + 1;
        at(GM[n], 67 + (col(k) - 1) * (TW + MASK.gap * msplit), 116 + (row(k) - 1) * (TH + MASK.gap * msplit));
        op(GM[n], t >= MSPLIT ? live : 0);
        op(GMF[n], msplit);
      }

      // scan path, drawn as in VMamba's figure: an arrow along each line of patches, dashed returns in between
      let shown = false;
      for (let d = 0; d < 4 && !shown; d++) {
        const a = visit(d, 0) - (d === 0 ? 0.35 : 0.05);
        const b = visit(d, L - 1) + (d === 0 ? 0.6 : 0.22);
        if (t < a || t > b) continue;
        shown = true;
        const pts = PTS[d];
        const hop = [];
        let x = pts[0][0];
        let y = pts[0][1];
        for (let k = 0; k < L - 1; k++) {
          const next = visit(d, k + 1);
          const p = seg(t, next - Math.min(0.3, (next - visit(d, k)) * 0.75), next);
          hop.push(p);
          x = lerp(x, pts[k + 1][0], p);
          y = lerp(y, pts[k + 1][1], p);
        }
        if (scan.__d !== d) {
          scan.__d = d;
          cur.style.stroke = DIRC[d];
          RET.forEach((el) => (el.style.stroke = DIRC[d]));
          RUN.forEach(([line]) => {
            line.style.stroke = DIRC[d];
            line.setAttribute('marker-end', `url(#${P}-arr-scan${d < 2 ? 0 : 2})`);
          });
        }
        for (let r = 0; r < N; r++) {
          const from = pts[N * r];
          const to = pts[N * r + N - 1];
          let p = 0;
          for (let h = 0; h < N - 1; h++) p += hop[N * r + h] / (N - 1);
          for (const el of RUN[r]) {
            attr(el, 'x1', from[0]);
            attr(el, 'y1', from[1]);
            attr(el, 'x2', r2(lerp(from[0], to[0], p)));
            attr(el, 'y2', r2(lerp(from[1], to[1], p)));
            op(el, p > 0.03 ? 1 : 0);
          }
          if (r < N - 1) {
            const back = pts[N * r + N];
            const q = hop[N * r + N - 1];
            attr(RET[r], 'x1', to[0]);
            attr(RET[r], 'y1', to[1]);
            attr(RET[r], 'x2', r2(lerp(to[0], back[0], q)));
            attr(RET[r], 'y2', r2(lerp(to[1], back[1], q)));
            op(RET[r], q > 0.03 ? 0.85 : 0);
          }
        }
        const o = win(t, a, b, 0.15, 0.2) * live;
        at(cur, x, y);
        op(cur, o);
        op(scan, o);
      }
      if (!shown) {
        op(cur, 0);
        op(scan, 0);
      }

      // patches leave the grid, pair by pair, for their sequence
      const leave = (el, d, k, isQ, hx, hy, runsOn) => {
        const slow = d === 0 && k < VIS;
        const dep = visit(d, k) + (slow ? (isQ ? 0.26 : 0.1) : isQ ? 0.06 : 0.02);
        const p = seg(t, dep, dep + (slow ? 0.55 : 0.42));
        if (p <= 0 || live <= 0 || (runsOn && p >= 1)) {
          op(el, 0);
          return;
        }
        const [cx, cy] = heroC(ORDER[d][k]);
        const sgn = isQ ? 1 : -1;
        at(el, lerp(cx + sgn * HERO.dx, hx, p), lerp(cy + sgn * HERO.dy, hy, p) - 20 * Math.sin(p * Math.PI), lerp(HERO.tw / TW, runsOn ? 0.55 : 1, p));
        op(el, Math.min(1, (t - dep) / 0.1) * (runsOn ? 1 - seg(p, 0.65, 1) : 1) * live);
      };
      for (let d = 0; d < 4; d++) {
        for (let j = 0; j < 2 * VIS; j++) leave(I[d][j], d, j >> 1, j & 1, TOK0 + PITCH * j, RY[d], false);
      }
      for (let n = 0; n < L - VIS; n++) {
        leave(IX[n][0], 0, n + VIS, 0, EI, RY[0], true);
        leave(IX[n][1], 0, n + VIS, 1, EI, RY[0], true);
      }

      // the mask feature is unfolded with a plain cross-scan
      for (let r = 0; r < 4; r++) {
        for (let j = 0; j < VIS; j++) {
          const a = SCAN0 + 0.2 + 0.3 * r + 0.12 * j;
          const p = seg(t, a, a + 0.5);
          if (p <= 0 || live <= 0) {
            op(GT[r][j], 0);
            continue;
          }
          const [cx, cy] = maskC(ORDER[r][j]);
          at(GT[r][j], lerp(cx, TOK0 + PITCH * j, p), lerp(cy, GY[r], p) - 12 * Math.sin(p * Math.PI));
          op(GT[r][j], Math.min(1, p * 6) * live);
        }
      }
    }

    function renderS6(t, live) {
      const i = Math.max(0, Math.min(VIS - 1, Math.floor((t - P0) / PSTEP)));
      const p0 = pT(i);
      const on = t >= P0 && t < PD + 1.4 ? live : 0;
      const rest = t >= PD; // past the visible positions: the scan runs on through the "…"

      // read heads: the same position in every direction
      const rh = on * (rest ? win(t, PD, PD + 1.1, 0.15, 0.3) : win(t, p0, p0 + 1.15, 0.15, 0.3));
      for (let d = 0; d < 4; d++) {
        if (rest) {
          at(RH[d], EI, RY[d], 0.5);
          at(RG[d], EG, GY[d], 0.7);
        } else {
          at(RH[d], TOK0 + PITCH * (2 * i) + PITCH / 2, RY[d]);
          at(RG[d], TOK0 + PITCH * i, GY[d]);
        }
        op(RH[d], rh);
        op(RG[d], rh);
      }

      // x^s: the mask patch of position i
      const ps = rest ? 0 : seg(t, p0 + 0.05, p0 + 0.85);
      if (on && ps > 0 && ps < 1) {
        const pt = along(PXS[i], ps);
        setTile(FS, ORDER[0][i]);
        at(FS, pt.x, pt.y, lerp(1, 0.6, seg(ps, 0.8, 1)));
        op(FS, on * win(ps, 0, 1, 0.06, 0.1));
      } else op(FS, 0);

      // x^q: the support/query patch pair of position i
      const pq = rest ? 0 : seg(t, p0 + 0.15, p0 + 0.95);
      if (on && pq > 0 && pq < 1) {
        const pt = along(PXQ[i], pq);
        const spread = lerp(PITCH / 2, 6, seg(pq, 0.55, 0.9));
        const sc = lerp(1, 0.6, seg(pq, 0.8, 1));
        setTile(FQ0, ORDER[0][i]);
        setTile(FQ1, ORDER[0][i]);
        at(FQ0, pt.x - spread, pt.y - (PITCH / 2 - spread) * 0.3, sc);
        at(FQ1, pt.x + spread, pt.y + (PITCH / 2 - spread) * 0.3, sc);
        const o = on * win(pq, 0, 1, 0.06, 0.1);
        op(FQ0, o);
        op(FQ1, o);
      } else {
        op(FQ0, 0);
        op(FQ1, 0);
      }

      // hidden state
      let pulse = Math.max(bump(t, PD + 0.1, PD + 0.45), bump(t, PD + 0.45, PD + 0.8));
      let done = 0;
      let count = 0;
      for (let n = 0; n < VIS; n++) {
        pulse = Math.max(pulse, bump(t, pT(n) + 0.75, pT(n) + 1.25));
        done += seg(t, pT(n) + 0.75, pT(n) + 1.1);
        if (t >= pT(n) + 0.9) count++;
        op(TP[n + 1], seg(t, pT(n) + 0.8, pT(n) + 1.1) * 0.75 * live);
      }
      op(TP[0], seg(t, T.s6 + 0.2, T.s6 + 0.6) * 0.75 * live);
      op(tpDots, lerp(0.35, 1, seg(t, PD + 0.2, PD + 0.7) * live));
      pulse *= live;
      op(nodeG, pulse * 0.8);
      op(nodeL, pulse * 0.6);
      scaleAbout(node, NODE.x, NODE.y, 1 + 0.07 * pulse);
      attr(nodeR, 'stroke-dasharray', `${r3(((done / VIS) * 0.8 + seg(t, PD, PD + 0.8) * 0.2) * live)} 1`);
      setText(nodeI, live < 0.5 ? 0 : t >= PD + 0.6 ? 'L' : count);

      // equation terms light up as they are used
      const hl = (id, a, b) => op(EQT[id], rest ? 0 : on * win(t, p0 + a, p0 + b, 0.12, 0.2));
      hl('Bs', 0.1, 0.95);
      hl('Bq', 0.2, 1.05);
      hl('Ah', 0.7, 1.3);
      hl('hi', 0.7, 1.3);
      hl('yi', 1.0, 1.62);
      hl('Ch', 1.0, 1.62);
      hl('Dx', 1.0, 1.62);
    }

    function renderMerge(t, live) {
      for (let d = 0; d < 4; d++) {
        for (let k = 0; k < L; k++) {
          const q = MQ[d][k];
          const shownInRow = k < VIS;
          const hx = shownInRow ? MX0 + PITCH * (2 * k + 1) : EM;
          const hy = RY[d];
          let x = hx;
          let y = hy;
          let sc = 1;
          let o = 0;
          let gx = hx - PITCH; // the dropped support slot of the same position
          let gsc = 1;
          let go = 0;

          if (shownInRow) {
            // 1) the output of position k appears: flown in for direction 1, popped in for the others
            if (d === 0) {
              const p = seg(t, pT(k) + 1.0, pT(k) + 1.62);
              o = go = Math.min(1, p * 6);
              if (p < 1) {
                const pt = along(PY[k], p);
                const spread = lerp(6, PITCH / 2, seg(p, 0.2, 0.55));
                x = pt.x + spread;
                gx = pt.x - spread;
                y = pt.y;
                sc = gsc = lerp(0.6, 1, seg(p, 0, 0.4));
              }
            } else {
              const a = pT(k) + 1.3 + 0.04 * d;
              const p = seg(t, a, a + 0.35, ease.back);
              o = go = Math.min(1, p * 2);
              sc = gsc = Math.max(0.01, p);
            }
            // 2) support positions are dropped
            go *= 1 - seg(t, T.merge + 0.3 + 0.08 * k, T.merge + 0.9 + 0.08 * k);
            const ghost = MG[d][k];
            at(ghost, gx, y, gsc);
            op(ghost, go * live);
          }

          // 3) query patches fold back onto the grid; the ones past the "…" come out of it
          const f0 = fold(d, k);
          const p = seg(t, f0, f0 + FOLD);
          if (p > 0) {
            const [cx, cy] = outC(ORDER[d][k]);
            x = lerp(hx, cx, p);
            y = lerp(hy, cy, p) - 14 * Math.sin(p * Math.PI);
            sc = lerp(shownInRow ? 1 : 0.6, OUT.tw / TW, p);
            o = (shownInRow ? o : Math.min(1, p * 5)) * (1 - seg(p, 0.8, 1));
          }
          at(q, x, y, sc);
          op(q, o * live);
        }
      }

      // the grid fills as the four directions are summed
      for (let k = 1; k <= L; k++) {
        let v = 0;
        for (let d = 0; d < 4; d++) {
          const arrive = fold(d, ORDER[d].indexOf(k)) + FOLD;
          v += seg(t, arrive - 0.15, arrive + 0.05);
        }
        op(OC[k - 1], (v / 4) * live);
      }
      const last = fold(3, L - 1) + FOLD;
      op(outG, bump(t, last, last + 1.1) * 0.6 * live);
    }

    function render(t) {
      const live = 1 - seg(t, END, DUR); // everything fades back to rest before the loop restarts

      // camera: zoom into the IMI-SS block and back out
      const z = seg(t, T.weave, T4) - seg(t, T.mlp, T.mlp + ZOOM);
      const kz = Math.pow(KM, z);
      const ox = FX * (1 - kz);
      const oy = FY * (1 - kz);
      const s = 1 / kz;
      tf(Aroot, `matrix(${r3(s)} 0 0 ${r3(s)} ${r2(-ox * s)} ${r2(-oy * s)})`);
      tf(Broot, `matrix(${r3(s * KM)} 0 0 ${r3(s * KM)} ${r2((MINI.x - ox) * s)} ${r2((MINI.y - oy) * s)})`);
      const aOp = 1 - seg(z, 0.3, 0.75, ease.lin);
      op(Aroot, aOp);
      attr(Aroot, 'visibility', aOp <= 0 ? 'hidden' : 'visible');
      const bz = r3(seg(z, 0.35, 0.8, ease.lin)); // labels of view B fade in as it grows
      if (Broot.__bz !== bz) {
        Broot.__bz = bz;
        Broot.style.setProperty('--bz', bz);
      }

      const G = {
        a1: win(t, 0, T.align + 0.3, 0.4, 0.4),
        a2: g(t, T.align, T.project),
        a3: g(t, T.project, T.weave + 0.8),
        a7: g(t, T.mlp + 0.4, END - 0.3),
        bw: g(t, T.weave, T.scan),
        b4: g(t, T.scan, T.s6),
        b5: g(t, T.s6, T.merge),
        b6: g(t, T.merge, T.mlp + 0.6)
      };
      for (const d of dims) {
        let e = 0;
        for (const k of d.groups) if (G[k] > e) e = G[k];
        const v = lerp(DIM, 1, e);
        op(d.el, d.inB ? lerp(1, v, z) : v);
      }

      F.render(t, live);
      LT.render(t, live);
      op(imissGlow, Math.max(bump(t, T.project + 2.3, T.project + 3.6), bump(t, T.mlp + 1.0, T.mlp + 2.0)) * 0.6 * live);

      renderScan(t, live);
      renderS6(t, live);
      renderMerge(t, live);
    }

    const xq = ms('x', 'q', 'i');
    const xs = ms('x', 's', 'i');
    const fm = (inner) => `<span class="fl-m">${inner}</span>`;

    return {
      duration: DUR,
      poster: END - 0.6,
      render,
      steps: [
        {
          at: T.mask,
          label: 'Mask feature',
          title: 'Encode the support mask',
          html: `The support ground truth ${m('g', 'sp')} goes through two Conv–Pooling stages and becomes the mask feature ${m('f', 'gsp')}, which carries the spatial layout of the lesion.`
        },
        {
          at: T.align,
          label: 'Align support',
          title: 'Align the support feature to each query',
          html: `A channel-wise correlation between ${m('f', 'q')} and ${m('f', 'sp')}, followed by a linear layer with softmax, gives a soft channel permutation ${fm('per')}. It aligns the single support feature, repeated over the batch, to every query.`
        },
        {
          at: T.project,
          label: 'Project',
          title: 'Project both streams',
          html: `The aligned support feature and the query feature pass through a Linear layer and a depth-wise convolution in parallel, as in a VSS block. Together with ${m('f', 'gsp')}, they enter the core of the module.`
        },
        {
          at: T.weave,
          label: 'Interleave',
          title: 'Split into patches and interleave',
          html: `Inside the core, the support feature ${m('f', 'sp')} and the query feature ${m('f', 'q')} are each split into patches. Every query patch is then placed next to the support patch at the same position, which gives a single interleaved feature. Image patches stand in for feature tokens here.`
        },
        {
          at: T.scan,
          label: 'Cross-scan',
          title: 'Interleaved cross-scan',
          html: `The interleaved grid is unfolded into a sequence along four scan directions, so the two patches of a position stay next to each other in every sequence. The mask feature ${m('f', 'gsp')} is split and unfolded along the same four directions.`
        },
        {
          at: T.s6,
          label: 'Multi-input S6',
          title: 'A state-space block with two inputs',
          html: `At each position, one hidden state reads the patch pair ${xq} and the mask patch ${xs}: ${m('h', 'i')} = ${fm('<span class="fl-ob">A</span>')}&thinsp;${m('h', 'i−1')} + ${fm('<span class="fl-ob">B</span><sup>q</sup>')}&thinsp;${xq} + ${fm('<span class="fl-ob">B</span><sup>s</sup>')}&thinsp;${xs}. The output ${m('y', 'i')} = ${fm('C')}&thinsp;${m('h', 'i')} + ${fm('D')}&thinsp;${xq} is read from the state and the patch pair only, so the mask guides the state without being copied to the output.`
        },
        {
          at: T.merge,
          label: 'Cross-merge',
          title: 'Interleaved cross-merge',
          html: `Only the query positions of each output sequence are kept. The four directions are folded back onto the grid and summed, giving the enhanced query feature, drawn here as the query with its lesion brought out.`
        },
        {
          at: T.mlp,
          label: 'Residual MLP',
          title: 'Residual connections and MLP',
          html: `Back in the bottleneck, a Linear layer, an MLP and two shortcut connections complete the block, in the same pattern as a VSS or Transformer block. The enhanced ${m('f', 'q')} continues to the decoder.`
        }
      ]
    };
  });
})();
