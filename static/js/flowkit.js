/*!
 * FlowKit: a tiny, dependency-free timeline player for the animated method figures.
 *
 * Every scene is a pure function of time, render(t). Playing, pausing, jumping to a
 * step and scrubbing all go through the same code path, so any frame can be shown
 * at any moment.
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ math */

  const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = {
    lin: (p) => p,
    io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    out: (p) => 1 - Math.pow(1 - p, 3),
    in: (p) => p * p * p,
    back: (p) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    }
  };
  /** Eased progress of t through [a, b]. */
  const seg = (t, a, b, e) => (e || ease.io)(c01((t - a) / (b - a)));
  /** 1 inside [a, b], with linear fades of length fi / fo at the two ends. */
  const win = (t, a, b, fi = 0.35, fo = 0.35) => Math.min(c01((t - a) / fi), c01((b - t) / fo));
  /** 0 -> 1 -> 0 over [a, b]. */
  const bump = (t, a, b) => Math.sin(c01((t - a) / (b - a)) * Math.PI);

  /* ------------------------------------------------------- cached DOM writes */

  const r2 = (x) => Math.round(x * 100) / 100;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const op = (el, v) => {
    v = Math.round(c01(v) * 250) / 250;
    if (el.__o !== v) {
      el.__o = v;
      el.style.opacity = v;
    }
  };
  const attr = (el, k, v) => {
    const c = el.__a || (el.__a = {});
    if (c[k] !== v) {
      c[k] = v;
      el.setAttribute(k, v);
    }
  };
  const tf = (el, v) => attr(el, 'transform', v);
  const at = (el, x, y, s) =>
    tf(el, s == null || s === 1 ? `translate(${r2(x)} ${r2(y)})` : `translate(${r2(x)} ${r2(y)}) scale(${r3(s)})`);
  const scaleAbout = (el, cx, cy, s) => tf(el, `translate(${cx} ${cy}) scale(${r3(s)}) translate(${-cx} ${-cy})`);

  /* ---------------------------------------------------------------- palette */

  const colors = {
    ink: '#1a2332', muted: '#5b6573', slate: '#93a0b2', rule: '#d5dbe4',
    blue: '#2f6fd0', blueT: '#e1ebfb', blueL: '#6ea0ee',
    coral: '#d9584a', coralT: '#fbe3df', coralL: '#ee8a7e',
    purple: '#7a5bc7', purpleT: '#ece6fa', purpleL: '#a48ae0',
    amber: '#d48806', amberT: '#fdeed0', amberL: '#f0b44a',
    teal: '#17917f', tealT: '#d9f1ec', tealL: '#4fc0ae',
    red: '#e0363a', grad: '#f08c00'
  };
  const TINTED = ['blue', 'coral', 'purple', 'amber', 'teal'];

  /* ------------------------------------------------------------- SVG markup */

  /** Arrow markers, "lit" gradients and a blur filter, all prefixed with p. */
  function defs(p) {
    const markers = ['slate', 'ink', 'blue', 'coral', 'purple', 'amber', 'teal', 'red']
      .map(
        (k) =>
          `<marker id="${p}-arr-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M1.2 1.6 L9 5 L1.2 8.4 Z" fill="${colors[k]}"/></marker>`
      )
      .join('');
    const grads = TINTED.map(
      (k) =>
        `<linearGradient id="${p}-lit-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colors[k + 'L']}"/><stop offset="1" stop-color="${colors[k]}"/></linearGradient>`
    ).join('');
    return `${markers}${grads}<filter id="${p}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>`;
  }

  /** Polyline with rounded corners. */
  function poly(pts, r = 9) {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const d1 = Math.hypot(x1 - x0, y1 - y0);
      const d2 = Math.hypot(x2 - x1, y2 - y1);
      const rr = Math.min(r, d1 / 2, d2 / 2);
      const ax = r2(x1 - ((x1 - x0) / d1) * rr);
      const ay = r2(y1 - ((y1 - y0) / d1) * rr);
      const bx = r2(x1 + ((x2 - x1) / d2) * rr);
      const by = r2(y1 + ((y2 - y1) / d2) * rr);
      d += ` L${ax} ${ay} Q${x1} ${y1} ${bx} ${by}`;
    }
    const l = pts[pts.length - 1];
    return `${d} L${l[0]} ${l[1]}`;
  }

  /**
   * A connector: grey base line, coloured overlay that fades in while the
   * connector is active, and two packets that travel along it.
   */
  function conn(p, id, d, color, o = {}) {
    const dash = o.dash ? ` stroke-dasharray="${o.dash}"` : '';
    const end = (k) => (o.noArrow ? '' : ` marker-end="url(#${p}-arr-${k})"`);
    const start = (k) => (o.both ? ` marker-start="url(#${p}-arr-${k})"` : '');
    const dot = `<g class="fl-cn-dot" style="opacity:0"><circle r="7" fill="${colors[color]}" opacity=".22"/><circle r="3.3" fill="${colors[color]}"/></g>`;
    return `<g class="fl-cn" data-id="${id}" data-color="${color}">
      <path class="fl-cn-base" d="${d}"${dash}${end('slate')}${start('slate')}/>
      <path class="fl-cn-ov" d="${d}" stroke="${colors[color]}"${dash}${end(color)}${start(color)} style="opacity:0"/>
      ${dot}${dot}
    </g>`;
  }

  /* -------------------------------------------------------- connector flows */

  class Flows {
    constructor(root) {
      this.map = {};
      root.querySelectorAll('.fl-cn').forEach((g) => {
        this.map[g.dataset.id] = {
          base: g.querySelector('.fl-cn-base'),
          ov: g.querySelector('.fl-cn-ov'),
          dots: Array.from(g.querySelectorAll('.fl-cn-dot')),
          color: colors[g.dataset.color],
          len: 0,
          acts: []
        };
      });
    }

    /**
     * Light connector `id` from time a; packets travel during [a, b]; the
     * coloured overlay stays on until `hold`. Options: rev, color, dots, period.
     */
    add(id, a, b, hold, o) {
      const c = this.map[id];
      if (!c) throw new Error(`FlowKit: unknown connector "${id}"`);
      c.acts.push(Object.assign({ a, b, hold: hold == null ? b : hold }, o));
      return this;
    }

    render(t, k = 1) {
      for (const id in this.map) {
        const c = this.map[id];
        let lit = 0;
        let act = null;
        for (const x of c.acts) {
          const l = seg(t, x.a, x.a + 0.3) * (1 - seg(t, x.hold, x.hold + 0.4));
          if (l > lit) lit = l;
          if (x.dots !== false && t >= x.a && t <= x.b) act = x;
        }
        op(c.ov, lit * k);
        if (!act) {
          for (const d of c.dots) op(d, 0);
          continue;
        }
        if (!c.len) c.len = c.base.getTotalLength();
        const period = act.period || Math.max(0.7, Math.min(1.5, c.len / 130));
        const n = c.dots.length;
        const color = act.color ? colors[act.color] : c.color;
        const lastBirth = Math.max(act.a, act.b - period) + 1e-6;
        for (let i = 0; i < n; i++) {
          const d = c.dots[i];
          const u = (t - act.a) / period - i / n;
          const p = u - Math.floor(u);
          if (u < 0 || t - p * period > lastBirth) {
            op(d, 0);
            continue;
          }
          const pt = c.base.getPointAtLength(c.len * (act.rev ? 1 - p : p));
          at(d, pt.x, pt.y);
          if (d.__c !== color) {
            d.__c = color;
            d.children[0].setAttribute('fill', color);
            d.children[1].setAttribute('fill', color);
          }
          op(d, Math.pow(Math.sin(p * Math.PI), 0.5) * k);
        }
      }
    }
  }

  /* ----------------------------------------------------------------- lights */

  /** Overlays that flash when a signal reaches them, then stay softly lit. */
  class Lights {
    constructor() {
      this.items = new Map();
    }

    add(el, a, hold, o = {}) {
      if (!el) throw new Error('FlowKit: Lights.add() got no element');
      let it = this.items.get(el);
      if (!it) this.items.set(el, (it = { acts: [], fx: null }));
      it.acts.push({
        a,
        hold: hold == null ? a : hold,
        dur: o.dur || 0.6,
        peak: o.peak == null ? 0.9 : o.peak,
        rest: o.rest == null ? 0.4 : o.rest
      });
      if (o.fx) it.fx = o.fx;
      return this;
    }

    render(t, k = 1) {
      this.items.forEach((it, el) => {
        let v = 0;
        let pulse = 0;
        for (const x of it.acts) {
          const b = bump(t, x.a, x.a + x.dur);
          const s = seg(t, x.a, x.a + 0.3) * (1 - seg(t, x.hold, x.hold + 0.4));
          v = Math.max(v, b * x.peak, s * x.rest);
          pulse = Math.max(pulse, b);
        }
        op(el, v * k);
        if (it.fx) it.fx(pulse * k, v * k);
      });
    }
  }

  /* ----------------------------------------------------------------- player */

  const ICON_PLAY =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8.5 5.2v13.6L19.5 12z" fill="currentColor"/></svg>';
  const ICON_PAUSE =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>';

  class Player {
    constructor(root, scene) {
      this.root = root;
      this.scene = scene;
      this.dur = scene.duration;
      this.steps = scene.steps.map((s, i, arr) =>
        Object.assign({}, s, { end: i + 1 < arr.length ? arr[i + 1].at : scene.duration })
      );
      this.t = 0;
      this.step = -1;
      this.playing = false;
      this.visible = false;
      this.reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.wantPlay = !this.reduced;
      this._last = 0;
      this._tick = this._tick.bind(this);

      this._buildUI();
      this.seek(this.reduced && scene.poster != null ? scene.poster : 0);
      this._sync();

      if ('IntersectionObserver' in global) {
        new IntersectionObserver(
          (entries) => {
            this.visible = entries[0].isIntersecting;
            this._sync();
          },
          { threshold: 0.3 }
        ).observe(root.querySelector('.flow-stage'));
      } else {
        this.visible = true;
        this._sync();
      }
    }

    _buildUI() {
      const root = this.root;
      this.btn = root.querySelector('.flow-play');
      this.track = root.querySelector('.flow-track');
      this.capNum = root.querySelector('.flow-caption-num');
      this.capTitle = root.querySelector('.flow-caption-title');
      this.capText = root.querySelector('.flow-caption-text');
      this.caption = root.querySelector('.flow-caption');

      this.track.innerHTML = this.steps
        .map(
          (s, i) =>
            `<button class="flow-seg" type="button" style="flex-grow:${r2(s.end - s.at)}" aria-label="Step ${i + 1}: ${s.title}">
              <span class="flow-seg-lbl"><span class="flow-seg-num">${i + 1}</span><span class="flow-seg-txt">${s.label}</span></span>
              <span class="flow-seg-bar"><i></i></span>
            </button>`
        )
        .join('');
      this.segs = Array.from(this.track.children);
      this.fills = this.segs.map((s) => s.querySelector('i'));

      this.btn.addEventListener('click', () => {
        this.wantPlay = !this.wantPlay;
        this._sync();
      });

      this.segs.forEach((el, i) => el.addEventListener('click', () => this.goStep(i)));

      // Drag across the step bars to scrub. Capture only once a drag has
      // really started, so that a plain click still reaches the step button.
      let drag = null;
      this.track.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        drag = { x: e.clientX, moved: false };
      });
      this.track.addEventListener('pointermove', (e) => {
        if (!drag) return;
        if (!drag.moved) {
          if (Math.abs(e.clientX - drag.x) < 5) return;
          drag.moved = true;
          this.track.setPointerCapture(e.pointerId);
          this.root.classList.add('is-scrubbing');
          this._setPlaying(false);
        }
        this.seek(this._timeAt(e.clientX));
      });
      const endDrag = () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        if (moved) {
          this.root.classList.remove('is-scrubbing');
          this._sync();
        }
      };
      this.track.addEventListener('pointerup', endDrag);
      this.track.addEventListener('pointercancel', endDrag);

      this.track.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const n = this.steps.length;
        const i = (this.step + (e.key === 'ArrowRight' ? 1 : n - 1)) % n;
        this.goStep(i);
        this.segs[i].focus();
      });
    }

    _timeAt(clientX) {
      for (let i = 0; i < this.segs.length; i++) {
        const r = this.segs[i].getBoundingClientRect();
        const isLast = i === this.segs.length - 1;
        if (clientX <= r.right || isLast) {
          const s = this.steps[i];
          return Math.min(this.dur - 0.001, lerp(s.at, s.end, c01((clientX - r.left) / r.width)));
        }
      }
      return 0;
    }

    goStep(i) {
      const s = this.steps[i];
      if (this.reduced) {
        // No motion requested: show the settled end of the step instead.
        this.seek(s.poster != null ? s.poster : Math.max(s.at, s.end - 0.6));
        return;
      }
      this.seek(s.at);
      this.wantPlay = true;
      this._sync();
    }

    seek(t) {
      this.t = t;
      this.scene.render(t);

      let i = this.steps.length - 1;
      while (i > 0 && t < this.steps[i].at) i--;
      const s = this.steps[i];
      if (i !== this.step) {
        this.step = i;
        this.segs.forEach((el, j) => {
          el.classList.toggle('is-current', j === i);
          el.classList.toggle('is-done', j < i);
          if (j === i) el.setAttribute('aria-current', 'step');
          else el.removeAttribute('aria-current');
          if (j !== i) this.fills[j].style.transform = '';
        });
        this.capNum.textContent = i + 1;
        this.capTitle.textContent = s.title;
        this.capText.innerHTML = s.html;
        this.caption.classList.remove('is-in');
        void this.caption.offsetWidth; // restart the fade
        this.caption.classList.add('is-in');
      }
      this.fills[i].style.transform = `scaleX(${r3(c01((t - s.at) / (s.end - s.at)))})`;
    }

    _sync() {
      this._setPlaying(this.wantPlay && this.visible);
      this.btn.innerHTML = this.wantPlay ? ICON_PAUSE : ICON_PLAY;
      this.btn.setAttribute('aria-label', this.wantPlay ? 'Pause animation' : 'Play animation');
    }

    _setPlaying(on) {
      if (on === this.playing) return;
      this.playing = on;
      if (on) {
        this._last = performance.now();
        requestAnimationFrame(this._tick);
      }
    }

    _tick(now) {
      if (!this.playing) return;
      const dt = Math.min(0.1, (now - this._last) / 1000);
      this._last = now;
      let t = this.t + dt;
      if (t >= this.dur) t -= this.dur;
      this.seek(t);
      requestAnimationFrame(this._tick);
    }
  }

  /**
   * Build the player chrome inside #id, let `build(stage)` draw the scene into
   * the stage, and start the player. `build` returns
   * { duration, steps: [{ at, label, title, html }], render(t), poster? }.
   */
  function mount(id, build) {
    const root = typeof id === 'string' ? document.getElementById(id) : id;
    if (!root) return null;
    root.classList.add('flow');
    root.innerHTML = `
      <div class="flow-head">
        <div class="flow-bar">
          <button class="flow-play" type="button"></button>
          <div class="flow-track" role="group" aria-label="Animation steps"></div>
        </div>
        <div class="flow-caption">
          <span class="flow-caption-num"></span>
          <div class="flow-caption-body">
            <h3 class="flow-caption-title"></h3>
            <p class="flow-caption-text"></p>
          </div>
        </div>
      </div>
      <div class="flow-stage"></div>`;
    const scene = build(root.querySelector('.flow-stage'));
    const player = new Player(root, scene);
    root.flowPlayer = player; // handy from the console: el.flowPlayer.seek(12)
    root.classList.add('is-ready');
    return player;
  }

  global.FlowKit = {
    c01, lerp, ease, seg, win, bump,
    op, attr, tf, at, scaleAbout, r2, r3,
    colors, defs, poly, conn,
    Flows, Lights, Player, mount
  };
})(window);
