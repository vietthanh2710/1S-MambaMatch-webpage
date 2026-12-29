/*
 * Animated version of Fig. 2: the one-shot + semi-supervised training flow.
 * Requires flowkit.js.
 */
(function () {
  'use strict';
  const K = window.FlowKit;
  if (!K) return;
  const { seg, win, bump, lerp, ease, op, attr, at, scaleAbout, poly, colors: C } = K;

  const P = 'ssl';
  const IMG = 'static/images/flow/';
  const m = (b, s) => `<span class="fl-m">${b}<sub>${s}</sub></span>`;

  K.mount('ssl-flow', (stage) => {
    /* ------------------------------------------------------------ geometry */
    const W = 1100;
    const H = 640;
    const TW = 104;
    const TH = 78;
    const ROW = { T: 105, S: 320, U: 530 };
    const NET = { T: 'coral', S: 'blue', U: 'blue' };
    const MVC = { T: 'amber', S: 'purple', U: 'purple' };
    const ENC = [[250, 14, 150], [282, 18, 112], [318, 22, 78], [358, 26, 50]];
    const DEC = [[572, 26, 50], [616, 22, 78], [656, 18, 112], [692, 14, 150]];
    const MV = { x: 436, w: 108, h: 56 };

    /* -------------------------------------------------------------- markup */
    const sym = (b, s) => `${b}<tspan class="fl-sub" dy="4">${s}</tspan>`;
    const dim = (groups, inner) => `<g data-g="${groups}">${inner}</g>`;
    const cn = (id, d, color, o) => K.conn(P, id, d, color, o);

    const thumb = (id, file, cx, cy, b, s, note, o = {}) => {
      const x = cx - TW / 2;
      const y = cy - TH / 2;
      const label = o.side
        ? `<text class="fl-mth" x="${x + TW + 10}" y="${cy - 3}">${sym(b, s)}</text>
           <text class="fl-note" x="${x + TW + 10}" y="${cy + 15}">${note}</text>`
        : `<text class="fl-mth" x="${x + 1}" y="${y - 9}">${sym(b, s)}${
            note ? `<tspan class="fl-note" dy="-4" dx="7">${note}</tspan>` : ''
          }</text>`;
      return `<g id="${P}-th-${id}">
        <rect class="fl-ph" x="${x}" y="${y}" width="${TW}" height="${TH}" rx="8"/>
        <clipPath id="${P}-cp-${id}"><rect x="${x}" y="${y}" width="${TW}" height="${TH}" rx="8"/></clipPath>
        <g class="fl-th-img">
          <image href="${IMG}${file}" x="${x}" y="${y}" width="${TW}" height="${TH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${P}-cp-${id})"/>
          <rect class="fl-th-frame" x="${x}" y="${y}" width="${TW}" height="${TH}" rx="8"/>
        </g>
        <rect class="fl-th-ring" x="${x - 3.5}" y="${y - 3.5}" width="${TW + 7}" height="${TH + 7}" rx="11" stroke="${C[o.ring || 'blue']}"/>
        ${label}
      </g>`;
    };

    const bars = (key, part, specs) =>
      specs
        .map(([x, w, h], i) => {
          const y = ROW[key] - h / 2;
          const c = NET[key];
          return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${C[c + 'T']}" stroke="${C[c]}" stroke-width="1.3"/>
            <rect id="${P}-${part}${key}${i}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#${P}-lit-${c})" style="opacity:0"/>`;
        })
        .join('');

    const mivss = (key) => {
      const c = MVC[key];
      const y = ROW[key] - MV.h / 2;
      return `<g id="${P}-mv${key}">
        <rect id="${P}-mvg${key}" x="${MV.x - 4}" y="${y - 4}" width="${MV.w + 8}" height="${MV.h + 8}" rx="16" fill="${C[c]}" filter="url(#${P}-blur)" style="opacity:0"/>
        <rect x="${MV.x}" y="${y}" width="${MV.w}" height="${MV.h}" rx="12" fill="${C[c + 'T']}" stroke="${C[c]}" stroke-width="1.6"/>
        <rect id="${P}-mvl${key}" x="${MV.x}" y="${y}" width="${MV.w}" height="${MV.h}" rx="12" fill="${C[c + 'L']}" style="opacity:0"/>
        <text class="fl-blk" x="${MV.x + MV.w / 2}" y="${ROW[key] + 5}" text-anchor="middle">MIVSS</text>
      </g>`;
    };

    const net = (key, tag, extra = '') => {
      const y = ROW[key];
      return `
        <text class="fl-tag" x="250" y="${y - 84}" style="fill:${C[NET[key]]}">${tag}</text>
        ${cn('em_' + key, `M${key === 'U' ? 423 : 387} ${y} L431 ${y}`, NET[key])}
        ${cn('md_' + key, `M547 ${y} L567 ${y}`, NET[key])}
        ${bars(key, 'enc', ENC)}
        ${extra}
        ${mivss(key)}
        ${bars(key, 'dec', DEC)}`;
    };

    const latent = `
      ${K.conn(P, 'em0_U', 'M386 530 L396 530', 'blue', { noArrow: true })}
      <g id="${P}-lat">
        <rect x="396" y="474" width="24" height="112" rx="8" fill="#fff" stroke="${C.ink}" stroke-width="1.3"/>
        <rect id="${P}-latl" x="396" y="474" width="24" height="112" rx="8" fill="url(#${P}-noise)" style="opacity:0"/>
        <text class="fl-blk fl-blk-sm" transform="translate(412 530) rotate(-90)" text-anchor="middle">Latent Aug.</text>
      </g>`;

    stage.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Animated overview of the 1S-MambaMatch training flow: a supervised one-shot pass on labeled data, followed by weak-to-strong consistency training on unlabeled data with an EMA teacher.">
      <defs>
        ${K.defs(P)}
        <pattern id="${P}-noise" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="8" height="8" fill="${C.purpleT}"/><rect width="4" height="8" fill="${C.purpleL}"/>
        </pattern>
        <clipPath id="${P}-cp-ghost"><rect x="-22" y="-16.5" width="44" height="33" rx="5"/></clipPath>
      </defs>

      <!-- weak -> strong augmentation -->
      ${dim('aug', `
        ${cn('aug1', poly([[66, 105], [40, 105], [40, 478], [64, 478]]), 'blue', { dash: '5 5' })}
        ${cn('aug2', poly([[40, 470], [40, 582], [64, 582]]), 'blue', { dash: '5 5' })}
        <text class="fl-note fl-ital" transform="translate(27 300) rotate(-90)" text-anchor="middle">Strong augmentation</text>
      `)}

      <!-- inputs -->
      ${dim('aug tea', thumb('xw', 'x_w.jpg', 122, 105, 'x', 'w', 'weak view', { ring: 'coral' }))}
      ${dim('sup tea', thumb('xsp', 'x_sp.jpg', 122, 215, 'x', 'sp', 'support', { ring: 'purple' }))}
      ${dim('sup', thumb('xq', 'x_q.jpg', 122, 330, 'x', 'q', 'labeled query'))}
      ${dim('aug str', thumb('xs1', 'x_s1.jpg', 122, 478, 'x', 's1', 'strong view'))}
      ${dim('aug str', thumb('xs2', 'x_s2.jpg', 122, 582, 'x', 's2', 'strong view'))}

      ${dim('tea', cn('xw_T', 'M178 105 L245 105', 'coral') + cn('xsp_T', poly([[178, 215], [212, 215], [212, 150], [245, 150]]), 'coral'))}
      ${dim('sup', cn('xsp_S', poly([[178, 215], [212, 215], [212, 275], [245, 275]]), 'blue') + cn('xq_S', 'M178 330 L245 330', 'blue'))}
      ${dim('str', cn('xs1_U', 'M178 478 L245 478', 'blue') + cn('xs2_U', 'M178 582 L245 582', 'blue'))}

      <!-- support mask and cached support features -->
      ${dim('tea', cn('gsp_T', 'M490 171 L490 139', 'purple'))}
      ${dim('sup', cn('gsp_S', 'M490 254 L490 286', 'purple'))}
      ${dim('cache str', cn('cache1', 'M490 351 L490 405', 'purple', { noArrow: true }))}
      ${dim('str', cn('cache2', 'M490 441 L490 496', 'purple'))}

      <!-- the three network passes -->
      ${dim('tea ema', net('T', 'EMA TEACHER') + cn('out_T', 'M709 105 L785 105', 'coral') + `
        <g id="${P}-sg">
          <path d="M739 114 L747 96 M747 114 L755 96" fill="none" stroke="${C.ink}" stroke-width="1.7" stroke-linecap="round"/>
          <path id="${P}-sgl" d="M739 114 L747 96 M747 114 L755 96" fill="none" stroke="${C.red}" stroke-width="2.4" stroke-linecap="round" style="opacity:0"/>
          <text class="fl-note" x="747" y="131" text-anchor="middle">no gradient</text>
        </g>`)}
      ${dim('sup upd', net('S', 'STUDENT') + cn('out_S', 'M709 320 L785 320', 'blue'))}
      ${dim('str upd', net('U', 'STUDENT · SHARED WEIGHTS', latent) + cn('o1_U', 'M709 478 L785 478', 'blue') + cn('o2_U', 'M709 582 L785 582', 'blue'))}

      ${dim('sup tea', thumb('gsp', 'g_sp.png', 490, 212, 'g', 'sp', 'support mask', { side: true, ring: 'purple' }))}
      ${dim('cache str', `
        <g id="${P}-chip">
          <rect x="440" y="408" width="100" height="32" rx="16" fill="${C.purpleT}" stroke="${C.purple}" stroke-width="1.4"/>
          <text class="fl-mth fl-mth-sm" x="490" y="428" text-anchor="middle">${sym('f', 'sp')}<tspan dy="-4"> · </tspan>${sym('f', 'gsp')}</text>
          <text class="fl-note" x="432" y="428" text-anchor="end">cached</text>
        </g>`)}

      <!-- weight links -->
      ${dim('ema', cn('ema', 'M647 258 L647 171', 'blue', { dash: '5 4' }) + `<text class="fl-note fl-ital" x="659" y="218">EMA weights</text>`)}
      ${dim('str upd', cn('shared', 'M647 386 L647 464', 'blue', { dash: '5 4', both: true }) + `<text class="fl-note fl-ital" x="659" y="429">Shared weights</text>`)}

      <!-- outputs and targets -->
      ${dim('tea self upd', thumb('pw', 'p_w.jpg', 842, 105, 'p', 'w', 'pseudo-label', { ring: 'coral' }))}
      ${dim('sup upd', thumb('yq', 'y_q.png', 842, 320, 'y', 'q', 'prediction', { ring: 'red' }))}
      ${dim('sup upd', thumb('gq', 'g_q.png', 1012, 320, 'g', 'q', 'ground truth', { ring: 'red' }))}
      ${dim('str self upd', thumb('ps1', 'p_s1.jpg', 842, 478, 'p', 's1', '', { ring: 'red' }))}
      ${dim('str self upd', thumb('ps2', 'p_s2.jpg', 842, 582, 'p', 's2', '', { ring: 'red' }))}
      ${dim('self upd', cn('pseudo', poly([[898, 105], [1082, 105], [1082, 530], [1070, 530]], 14), 'coral'))}
      ${dim('self upd', thumb('pw2', 'p_w.jpg', 1012, 530, 'p', 'w', 'target', { ring: 'red' }))}
      <g id="${P}-ghost" style="opacity:0">
        <image href="${IMG}p_w.jpg" x="-22" y="-16.5" width="44" height="33" preserveAspectRatio="xMidYMid slice" clip-path="url(#${P}-cp-ghost)"/>
        <rect x="-22" y="-16.5" width="44" height="33" rx="5" fill="none" stroke="${C.coral}" stroke-width="1.6"/>
      </g>

      <!-- losses -->
      ${dim('lsup upd', `
        <g id="${P}-lsup">
          <path class="fl-loss" d="M901 320 L953 320" marker-start="url(#${P}-arr-red)" marker-end="url(#${P}-arr-red)"/>
          <g class="fl-loss-lbl"><text class="fl-mth fl-loss-txt" x="927" y="304" text-anchor="middle">${sym('ℒ', 'sup')}</text></g>
        </g>`)}
      ${dim('lself upd', `
        <g id="${P}-lself">
          <path class="fl-loss" d="${poly([[955, 530], [927, 530], [927, 478], [901, 478]], 8)}" marker-end="url(#${P}-arr-red)"/>
          <path class="fl-loss" d="${poly([[955, 530], [927, 530], [927, 582], [901, 582]], 8)}" marker-end="url(#${P}-arr-red)"/>
          <g class="fl-loss-lbl"><text class="fl-mth fl-loss-txt" x="929" y="461" text-anchor="middle">${sym('ℒ', 'self')}</text></g>
        </g>`)}
      ${dim('upd', `<text id="${P}-formula" class="fl-mth fl-mth-sm" x="1090" y="616" text-anchor="end">ℒ = α ${sym('ℒ', 'sup')}<tspan dy="-4"> + β Σ </tspan>${sym('ℒ', 'self')}</text>`)}
    </svg>`;

    /* ------------------------------------------------------------- lookups */
    const svg = stage.querySelector('svg');
    const $ = (id) => {
      const el = svg.querySelector(`#${P}-${id}`);
      if (!el) throw new Error(`flow-ssl: missing #${P}-${id}`);
      return el;
    };
    const dims = Array.from(svg.querySelectorAll('[data-g]')).map((el) => ({ el, groups: el.dataset.g.split(' ') }));
    const F = new K.Flows(svg);
    const L = new K.Lights();

    const TH_IDS = ['xw', 'xsp', 'xq', 'xs1', 'xs2', 'gsp', 'pw', 'yq', 'gq', 'ps1', 'ps2', 'pw2'];
    const th = {};
    TH_IDS.forEach((id) => {
      const g = $('th-' + id);
      th[id] = {
        ph: g.querySelector('.fl-ph'),
        img: g.querySelector('.fl-th-img'),
        clip: g.querySelector('clipPath rect'),
        ring: g.querySelector('.fl-th-ring')
      };
    });

    /* -------------------------------------------------------------- schedule */
    const S = [0, 5.2, 8.0, 12.2, 17.0, 20.8]; // step starts
    const END = 25.6;
    const DUR = 26.4;

    const wave = (key, part, a, hold, rev) => {
      for (let i = 0; i < 4; i++) L.add($(`${part}${key}${rev ? 3 - i : i}`), a + 0.24 * i, hold);
    };
    const pulse = (key, a, hold) => {
      const glow = $('mvg' + key);
      const box = $('mv' + key);
      const cx = MV.x + MV.w / 2;
      L.add($('mvl' + key), a, hold, {
        dur: 0.9,
        peak: 0.55,
        rest: 0.3,
        fx: (p) => {
          op(glow, p * 0.75);
          scaleAbout(box, cx, ROW[key], 1 + 0.06 * p);
        }
      });
    };
    const ring = (id, a, dur = 1.0) => L.add(th[id].ring, a, a, { dur, rest: 0 });

    // 1. supervised one-shot pass
    ring('xq', 0.15);
    ring('xsp', 0.15);
    F.add('xq_S', 0.3, 1.7, S[1]).add('xsp_S', 0.3, 1.7, S[1]);
    wave('S', 'enc', 1.1, S[1]);
    ring('gsp', 1.5);
    F.add('gsp_S', 1.7, 2.7, S[1]).add('em_S', 2.0, 2.7, S[1]);
    pulse('S', 2.4, S[1]);
    F.add('md_S', 2.8, 3.5, S[1]);
    wave('S', 'dec', 3.0, S[1]);
    F.add('cache1', 3.0, 4.2, S[1]);
    F.add('out_S', 3.6, 4.4, S[1]);
    ring('yq', 4.4, 0.9);
    ring('gq', 4.4, 0.9);

    // 2. weak and strong views
    ring('xw', 5.3);
    F.add('aug1', 5.5, 7.3, S[2]).add('aug2', 5.9, 7.5, S[2]);

    // 3. EMA teacher -> pseudo-label
    ring('xw', 8.1);
    ring('xsp', 8.1);
    F.add('xw_T', 8.2, 9.5, S[3]).add('xsp_T', 8.2, 9.5, S[3]);
    wave('T', 'enc', 9.0, S[3]);
    ring('gsp', 9.3);
    F.add('gsp_T', 9.5, 10.4, S[3]).add('em_T', 9.8, 10.5, S[3]);
    pulse('T', 10.2, S[3]);
    F.add('md_T', 10.5, 11.2, S[3]);
    wave('T', 'dec', 10.7, S[3]);
    F.add('out_T', 11.2, 12.0, S[3]);
    L.add($('sgl'), 11.5, S[3], { dur: 0.8, rest: 0.6 });

    // 4. student on the strong views
    ring('xs1', 12.3);
    ring('xs2', 12.3);
    F.add('shared', 12.4, 12.4, S[4], { dots: false });
    F.add('xs1_U', 12.4, 13.7, S[4]).add('xs2_U', 12.4, 13.7, S[4]);
    wave('U', 'enc', 13.1, S[4]);
    L.add($('latl'), 13.9, S[4], { dur: 1.2, peak: 0.85, rest: 0.25 });
    F.add('cache1', 13.6, 13.6, S[4], { dots: false });
    F.add('cache2', 13.8, 14.9, S[4]).add('em_U', 14.1, 14.9, S[4]).add('em0_U', 13.9, 13.9, S[4], { dots: false });
    pulse('U', 14.7, S[4]);
    F.add('md_U', 15.0, 15.7, S[4]);
    wave('U', 'dec', 15.2, S[4]);
    F.add('o1_U', 15.8, 16.6, S[4]).add('o2_U', 15.8, 16.6, S[4]);

    // 5. adaptive self-supervised loss
    ring('pw', 17.0);
    F.add('pseudo', 17.1, 18.3, END, { dots: false });
    ring('pw2', 18.5, 0.9);
    ring('ps1', 18.9, 0.9);
    ring('ps2', 18.9, 0.9);

    // 6. update: gradients flow back through the student, EMA to the teacher
    const back = { rev: true, color: 'grad' };
    F.add('shared', 21.0, 21.0, END, { dots: false });
    F.add('out_S', 21.3, 22.2, END, back).add('o1_U', 21.3, 22.2, END, back).add('o2_U', 21.3, 22.2, END, back);
    wave('S', 'dec', 21.9, END, true);
    wave('U', 'dec', 21.9, END, true);
    F.add('md_S', 22.6, 23.3, END, back).add('md_U', 22.6, 23.3, END, back);
    pulse('S', 22.8, END);
    pulse('U', 22.8, END);
    F.add('em_S', 23.2, 23.9, END, back).add('em_U', 23.2, 23.9, END, back).add('em0_U', 23.3, 23.3, END, { dots: false });
    wave('S', 'enc', 23.4, END, true);
    wave('U', 'enc', 23.4, END, true);
    L.add($('sgl'), 21.3, END, { dur: 0.8, rest: 0.6 });
    F.add('ema', 23.8, 25.5, END, { period: 0.9 });
    wave('T', 'dec', 24.4, END);
    wave('T', 'enc', 24.4, END);
    pulse('T', 24.6, END);

    /* --------------------------------------------------------------- render */
    const DIM = 0.28;
    const g = (t, a, b) => win(t, a - 0.1, b + 0.3, 0.4, 0.4);
    const pseudoPath = F.map.pseudo.base;
    let pseudoLen = 0;

    // wipe an image in over its placeholder; `live` fades it back out before the loop restarts
    const reveal = (id, p, live) => {
      const x = th[id];
      op(x.ph, 1 - p * live);
      op(x.img, p > 0 ? live : 0);
      attr(x.clip, 'width', K.r2(TW * p));
    };
    const lsup = $('lsup');
    const lself = $('lself');
    const lsupLbl = lsup.querySelector('.fl-loss-lbl');
    const lselfLbl = lself.querySelector('.fl-loss-lbl');
    const lossLines = Array.from(svg.querySelectorAll('.fl-loss'));
    const noise = $('noise');
    const ghost = $('ghost');
    const chip = $('chip');
    const formula = $('formula');

    function render(t) {
      const live = 1 - seg(t, END, DUR); // everything fades back to rest before the loop restarts
      const G = {
        sup: win(t, 0, S[1] + 0.3, 0.4, 0.4),
        aug: g(t, S[1], S[2]),
        tea: g(t, S[2], S[3]),
        str: g(t, S[3], S[4]),
        self: g(t, S[4], S[5]),
        upd: g(t, S[5], END - 0.3),
        ema: g(t, 23.6, END - 0.3),
        cache: g(t, 3.0, S[1]),
        lsup: g(t, 4.4, S[1]),
        lself: g(t, 18.6, S[5])
      };
      for (const d of dims) {
        let e = 0;
        for (const k of d.groups) if (G[k] > e) e = G[k];
        op(d.el, lerp(DIM, 1, e));
      }

      F.render(t, live);
      L.render(t, live);

      reveal('yq', seg(t, 3.9, 4.5, ease.out), live);
      reveal('xs1', seg(t, 6.6, 7.2, ease.out), live);
      reveal('xs2', seg(t, 6.9, 7.5, ease.out), live);
      reveal('pw', seg(t, 11.4, 12.0, ease.out), live);
      reveal('ps1', seg(t, 16.0, 16.6, ease.out), live);
      reveal('ps2', seg(t, 16.1, 16.7, ease.out), live);
      reveal('pw2', seg(t, 18.2, 18.7, ease.out), live);

      // support features are stored after the supervised pass
      const chipIn = seg(t, 3.5, 4.0, ease.back) * live;
      op(chip, Math.min(1, chipIn * 1.5));
      scaleAbout(chip, 490, 424, 0.7 + 0.3 * chipIn + 0.08 * bump(t, 13.6, 14.4));

      // the pseudo-label travels to the loss
      const fly = seg(t, 17.1, 18.3);
      if (fly > 0 && fly < 1) {
        if (!pseudoLen) pseudoLen = pseudoPath.getTotalLength();
        const pt = pseudoPath.getPointAtLength(pseudoLen * fly);
        at(ghost, pt.x, pt.y, 1 - 0.25 * bump(t, 17.1, 18.3));
        op(ghost, win(t, 17.1, 18.3, 0.15, 0.15));
      } else {
        op(ghost, 0);
      }

      // loss arrows: dashes march while a loss is being computed
      const supOn = Math.max(G.lsup, G.upd);
      const selfOn = Math.max(G.lself, G.upd);
      const march = supOn > 0.02 || selfOn > 0.02 ? K.r2(-t * 22) : 0;
      for (const el of lossLines) attr(el, 'stroke-dashoffset', march);
      scaleAbout(lsupLbl, 927, 300, 0.8 + 0.2 * supOn);
      scaleAbout(lselfLbl, 929, 457, 0.8 + 0.2 * selfOn);
      op(lsup, seg(t, 4.3, 4.8) * live);
      op(lself, seg(t, 18.6, 19.1) * live);

      attr(noise, 'patternTransform', `rotate(35) translate(${K.r2((t * 14) % 8)} 0)`);

      const fIn = seg(t, S[5] + 0.1, S[5] + 0.7, ease.out) * live;
      op(formula, fIn);
      attr(formula, 'dy', K.r2(8 * (1 - fIn)));
    }

    return {
      duration: DUR,
      poster: 20.4,
      render,
      steps: [
        {
          at: S[0],
          label: 'Supervised pass',
          title: 'Supervised one-shot pass',
          html: `A labeled query ${m('x', 'q')} is segmented with the help of a single support pair (${m('x', 'sp')}, ${m('g', 'sp')}). The MIVSS bottleneck fuses support and query features, and the prediction ${m('y', 'q')} is compared with the ground truth ${m('g', 'q')} through ${m('ℒ', 'sup')}. The encoded support features ${m('f', 'sp')} and ${m('f', 'gsp')} are kept for later.`
        },
        {
          at: S[1],
          label: 'Weak & strong views',
          title: 'Weak and strong views of an unlabeled image',
          html: `Each unlabeled image is weakly augmented into ${m('x', 'w')}, then strongly augmented twice (color jitter, grayscale, blur, CutMix) to give ${m('x', 's1')} and ${m('x', 's2')}.`
        },
        {
          at: S[2],
          label: 'EMA teacher',
          title: 'The EMA teacher produces the pseudo-label',
          html: `Guided by the same support pair, the EMA teacher predicts ${m('p', 'w')} from the weak view. No gradient flows through this branch, which keeps the pseudo-label stable.`
        },
        {
          at: S[3],
          label: 'Student, strong views',
          title: 'The student segments the strong views',
          html: `The student encodes ${m('x', 's1')} and ${m('x', 's2')}, perturbs their features with latent augmentation (channel dropout, noise injection, channel shuffle), and reuses the cached ${m('f', 'sp')}, ${m('f', 'gsp')} in MIVSS to predict ${m('p', 's1')} and ${m('p', 's2')}.`
        },
        {
          at: S[4],
          label: 'Self-supervised loss',
          title: 'Adaptive self-supervised loss',
          html: `${m('p', 'w')} supervises both strong predictions. An entropy-based weight lets confident pixels count more, while uncertain pixels are not discarded: they receive an entropy penalty instead.`
        },
        {
          at: S[5],
          label: 'Update',
          title: 'Update the student, then the teacher',
          html: `The student is trained with <span class="fl-m">ℒ</span> = <span class="fl-m">α</span>&thinsp;${m('ℒ', 'sup')} + <span class="fl-m">β</span>&thinsp;Σ&thinsp;${m('ℒ', 'self')}(${m('p', 'si')}, ${m('p', 'w')}). Its weights are then copied into the teacher as an exponential moving average.`
        }
      ]
    };
  });
})();
