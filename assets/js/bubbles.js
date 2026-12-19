/* Eco One: bubble pit under the footer
   ---------------------------------------------------------------
   When someone reaches the very bottom of the page, a lit pit opens under the footer and
   soap bubbles drop into it. They fall lightly, squash and wobble when they land, and pile
   up. A few seconds later the footer drops back down; each bubble it presses flattens and
   pops into a ring and a spray of droplets. Bubbles can also be tapped to pop them.

   How it works: the pit is a fixed layer at the bottom of the screen, behind the page.
   A transparent spacer after the footer lets it show through. The footer's bottom edge is
   the "ceiling" that comes down on the bubbles, whether the page drops on its own or the
   visitor scrolls up. Turned off for people who ask for reduced motion. */
(() => {
  const pit = document.querySelector('[data-pit]');
  const space = document.querySelector('[data-pit-space]');
  const lid = document.querySelector('[data-pit-lid]') || space;
  if (!pit || !space) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;

  const canvas = pit.querySelector('canvas');
  const ctx = canvas.getContext('2d');

  /* ---- Tuning ---- */
  const G = 1500;            // gravity, px/s²
  const AIR = 2.6;           // air drag: bubbles are light, so they float down
  const FLOOR_BOUNCE = 0.42; // restitution against the floor
  const PAIR_BOUNCE = 0.25;  // restitution between bubbles
  const SQ_K = 720;          // squash spring stiffness (wobble speed)
  const SQ_C = 13;           // squash damping (how fast the wobble dies)
  const REST_MS = 2200;      // how long the pile rests before the footer drops
  const POP_AT = 0.5;        // pops when pressed to half its height

  let W = 0, H = 0, dpr = 1;
  let bubbles = [];
  let bursts = [];
  let state = 'idle';        // idle → filling → resting → dropping → idle
  let stateAt = 0;
  let raf = 0;
  let last = 0;
  let dropFrom = 0, dropTo = 0;
  const sprites = new Map();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = pit.clientWidth;
    H = pit.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    sprites.clear();
  }

  /* ---- One bubble, drawn once per size and reused as a sprite ---- */
  function sprite(r) {
    const key = Math.round(r);
    if (sprites.has(key)) return sprites.get(key);
    const pad = 3;
    const size = Math.ceil((key + pad) * 2 * dpr);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const R = key, cx = R + pad, cy = R + pad;

    // Thin film: clear in the middle, denser toward the edge
    let grad = g.createRadialGradient(cx, cy, R * 0.15, cx, cy, R);
    grad.addColorStop(0, 'rgba(255,255,255,0.02)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.05)');
    grad.addColorStop(0.92, 'rgba(220,255,226,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0.30)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();

    // Iridescent rim, like oil on soap film
    if (g.createConicGradient) {
      const cg = g.createConicGradient(-0.6, cx, cy);
      cg.addColorStop(0.00, 'rgba(255,140,220,0.55)');
      cg.addColorStop(0.18, 'rgba(120,200,255,0.50)');
      cg.addColorStop(0.36, 'rgba(90,255,140,0.55)');
      cg.addColorStop(0.55, 'rgba(255,240,140,0.45)');
      cg.addColorStop(0.75, 'rgba(255,150,200,0.40)');
      cg.addColorStop(1.00, 'rgba(255,140,220,0.55)');
      g.strokeStyle = cg;
      g.lineWidth = Math.max(1.2, R * 0.07);
      g.beginPath(); g.arc(cx, cy, R - g.lineWidth / 2, 0, Math.PI * 2); g.stroke();
    }
    // Crisp outer edge
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 0.9;
    g.beginPath(); g.arc(cx, cy, R - 0.45, 0, Math.PI * 2); g.stroke();

    // Green light bouncing up from the floor
    grad = g.createRadialGradient(cx, cy + R * 0.9, 0, cx, cy + R * 0.9, R * 0.9);
    grad.addColorStop(0, 'rgba(55,252,77,0.40)');
    grad.addColorStop(1, 'rgba(55,252,77,0)');
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = grad; g.fillRect(cx - R, cy, R * 2, R);
    g.restore();

    // Window highlight (top left) and a small secondary glint
    g.save();
    g.translate(cx - R * 0.36, cy - R * 0.42);
    g.rotate(-0.65);
    grad = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.scale(1, 0.48);
    g.beginPath(); g.arc(0, 0, R * 0.34, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.arc(cx + R * 0.38, cy + R * 0.44, Math.max(0.8, R * 0.05), 0, Math.PI * 2); g.fill();

    const s = { canvas: c, pad, R: key };
    sprites.set(key, s);
    return s;
  }

  /* ---- Bubbles ---- */
  function makeBubbles() {
    const scale = W < 640 ? 0.72 : W < 1024 ? 0.86 : 1;
    const n = Math.max(10, Math.min(26, Math.round(W / 62)));
    bubbles = [];
    for (let i = 0; i < n; i++) {
      const roll = Math.random();
      const r = (roll < 0.28 ? 44 + Math.random() * 26 : roll < 0.75 ? 24 + Math.random() * 16 : 12 + Math.random() * 9) * scale;
      bubbles.push({
        r,
        x: r + Math.random() * (W - 2 * r),
        y: -r - Math.random() * 60,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 120,
        born: Math.random() * 1300,   // ms after the pit opens
        live: false,
        inside: false,
        s: 0, sv: 0,                  // squash amount and its speed (spring)
        ang: Math.PI / 2,             // direction of the squash
        press: 1,                     // height left when the footer presses it
        sway: Math.random() * Math.PI * 2,
      });
    }
  }

  function pop(b) {
    if (b.dead) return;
    b.dead = true;
    const drops = [];
    const k = 8 + Math.round(b.r / 5);
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 110 + Math.random() * 260;
      drops.push({
        x: b.x + Math.cos(a) * b.r * 0.9, y: b.y + Math.sin(a) * b.r * 0.9 * b.press,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 60,
        r: 0.7 + Math.random() * 1.6,
      });
    }
    bursts.push({ x: b.x, y: b.y, r: b.r, press: b.press, t: 0, drops });
  }

  /* ---- Physics step ---- */
  function step(dt, ceil, tms) {
    const floor = H;
    for (const b of bubbles) {
      if (b.dead) continue;
      if (!b.live) { if (tms >= b.born) b.live = true; else continue; }

      // light fall with air drag and a gentle sway
      b.vy += G * dt;
      b.vx += Math.sin(tms / 420 + b.sway) * 22 * dt;
      const drag = Math.exp(-AIR * dt);
      b.vx *= drag; b.vy *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt;

      // squash spring
      b.sv += (-SQ_K * b.s - SQ_C * b.sv) * dt;
      b.s += b.sv * dt;
      b.s = Math.max(-0.14, Math.min(0.36, b.s));

      // walls
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.4; }
      if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.4; }

      // floor: bounce and squash by impact speed
      if (b.y + b.r > floor) {
        b.y = floor - b.r;
        if (b.vy > 30) {
          b.sv += b.vy * 0.0115;
          b.ang = Math.PI / 2;
          b.vy = -b.vy * FLOOR_BOUNCE;
        } else b.vy = 0;
        b.vx *= 0.985;
      }
      if (b.y - b.r > ceil + 2) b.inside = true;
    }

    // bubble against bubble
    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i];
      if (a.dead || !a.live) continue;
      for (let j = i + 1; j < bubbles.length; j++) {
        const c = bubbles[j];
        if (c.dead || !c.live) continue;
        const dx = c.x - a.x, dy = c.y - a.y;
        const min = (a.r + c.r) * 0.96; // soft: films overlap a touch
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const over = min - d;
        const ma = a.r * a.r, mc = c.r * c.r, tot = ma + mc;
        a.x -= nx * over * (mc / tot); a.y -= ny * over * (mc / tot);
        c.x += nx * over * (ma / tot); c.y += ny * over * (ma / tot);
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) {
          const jimp = -(1 + PAIR_BOUNCE) * rv / (1 / ma + 1 / mc);
          a.vx -= jimp * nx / ma; a.vy -= jimp * ny / ma;
          c.vx += jimp * nx / mc; c.vy += jimp * ny / mc;
          const hit = Math.min(0.25, -rv * 0.004);
          a.sv += hit * 1.4; a.ang = Math.atan2(ny, nx);
          c.sv += hit * 1.4; c.ang = Math.atan2(ny, nx);
        }
      }
    }

    // the footer's edge coming down presses bubbles flat, then pops them
    for (const b of bubbles) {
      if (b.dead || !b.live) continue;
      if (!b.inside) { b.press = 1; continue; }
      const room = floor - ceil;
      if (b.y - b.r * b.press < ceil) {
        if (room >= b.r * 2) { b.y = ceil + b.r; b.vy = Math.max(b.vy, 0); b.press = 1; }
        else {
          b.press = room / (2 * b.r);
          b.y = ceil + room / 2;
          b.vy = 0;
          if (b.press < POP_AT) pop(b);
        }
      } else if (b.press < 1) b.press = Math.min(1, b.press + dt * 3);
    }
    bubbles = bubbles.filter(b => !b.dead);

    for (const p of bursts) {
      p.t += dt;
      for (const d of p.drops) { d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
    }
    bursts = bursts.filter(p => p.t < 0.45);
  }

  /* ---- Drawing ---- */
  function draw(ceil) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, Math.max(0, ceil), W, H); ctx.clip();

    for (const b of bubbles) {
      if (!b.live) continue;
      const sp = sprite(b.r);
      // squash along the last impact, plus any pressing from above
      const s = b.s;
      const sy = 1 - s, sx = 1 / Math.sqrt(sy); // keep the volume when it squashes
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.press < 1) {
        ctx.scale(1 / Math.sqrt(b.press), b.press);
      } else {
        ctx.rotate(b.ang - Math.PI / 2);
        ctx.scale(sx, sy);
        ctx.rotate(-(b.ang - Math.PI / 2));
      }
      const R = sp.R + sp.pad;
      ctx.drawImage(sp.canvas, -R, -R, R * 2, R * 2);
      ctx.restore();
    }

    for (const p of bursts) {
      const k = p.t / 0.45;
      // the film snaps back as a fading ring
      if (p.t < 0.16) {
        const q = p.t / 0.16;
        ctx.strokeStyle = `rgba(230,255,235,${0.75 * (1 - q)})`;
        ctx.lineWidth = Math.max(0.6, 1.6 * (1 - q));
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * (1 + q * 0.28) / Math.sqrt(p.press), p.r * (1 + q * 0.28) * p.press, 0, 0, Math.PI * 2);
        ctx.stroke();
        // brief flash at the moment of popping
        ctx.fillStyle = `rgba(255,255,255,${0.10 * (1 - q)})`;
        ctx.fill();
      }
      // droplets fly off and fall
      ctx.fillStyle = `rgba(225,255,230,${0.9 * (1 - k)})`;
      for (const d of p.drops) { ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  /* ---- Where the footer's bottom edge is, in pit coordinates ---- */
  function ceiling() {
    const top = lid.getBoundingClientRect().bottom;
    return Math.max(0, top - (window.innerHeight - H));
  }
  const atBottom = () => space.getBoundingClientRect().bottom <= window.innerHeight + 2 && space.getBoundingClientRect().top <= window.innerHeight - H * 0.85;

  /* ---- The footer drop ----
     The footer falls with gravity. When it meets the pile the bubbles cushion it: it slows
     while they flatten, speeds up again as they pop, then lands with a small bounce. */
  const LID_G = 2600;        // px/s²
  let lidPos = 0, lidV = 0, lidBounced = false;
  function startDrop() {
    const vis = window.innerHeight - space.getBoundingClientRect().top;
    dropFrom = window.scrollY;
    dropTo = Math.max(0, window.scrollY - vis);
    lidPos = 0; lidV = 0; lidBounced = false;
    state = 'dropping';
    stateAt = simT;
  }
  function dropStep(dt) {
    const dist = dropFrom - dropTo;
    lidV += LID_G * dt;
    const pressing = bubbles.some(b => b.press < 0.98);
    if (pressing) lidV = Math.max(150, lidV * Math.exp(-9 * dt)); // cushioned by the pile
    lidPos += lidV * dt;
    if (lidPos >= dist) {
      lidPos = dist;
      if (!lidBounced && lidV > 200) { lidV = -lidV * 0.16; lidBounced = true; }
      else if (lidV > 0) lidV = 0;
    }
    window.scrollTo({ top: dropFrom - lidPos, behavior: 'instant' });
    return lidPos >= dist && lidV === 0;
  }

  /* ---- Main loop (runs on its own clock, so it can be slowed down to inspect) ---- */
  let simT = 0;
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016) * (window.__bubbleSpeed || 1);
    last = now;
    simT += dt * 1000;
    const tms = simT - stateAt;

    if (state === 'dropping' && dropStep(dt)) { state = 'idle'; stateAt = simT; }
    const ceil = ceiling();

    const sub = 4;
    const born = state === 'filling' || state === 'resting' ? tms : 1e9;
    for (let i = 0; i < sub; i++) step(dt / sub, ceil, born);
    draw(ceil);

    if (state === 'filling' && tms > 1500) state = 'resting';
    if (state === 'resting' && tms > 1500 + REST_MS) startDrop();

    // footer back over the pit: clear up and stop
    const covered = space.getBoundingClientRect().top >= window.innerHeight - 1;
    if (covered && state !== 'dropping') bubbles = [];
    if (!bubbles.length && !bursts.length && state !== 'dropping') {
      state = 'idle';
      pit.classList.remove('show');
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function open() {
    if (state !== 'idle' || raf) return;
    resize();
    makeBubbles();
    bursts = [];
    pit.classList.add('show');
    state = 'filling';
    last = performance.now();
    stateAt = simT;
    raf = requestAnimationFrame(frame);
  }

  // A visitor scrolling or touching during the drop takes over: stop moving the page
  const takeOver = () => { if (state === 'dropping') { state = 'resting'; stateAt = simT - 1500; } };
  ['wheel', 'touchstart', 'keydown'].forEach(e => window.addEventListener(e, takeOver, { passive: true }));

  // Show the pit whenever the spacer is on screen; open it at the very bottom
  let armed = true;
  const onScroll = () => {
    const r = space.getBoundingClientRect();
    if (r.top < window.innerHeight) pit.classList.add('show');
    else if (!raf) pit.classList.remove('show');
    if (r.top >= window.innerHeight) armed = true;      // re-arm once the pit is fully covered
    if (armed && atBottom()) { armed = false; open(); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { if (raf) resize(); onScroll(); });
  onScroll();

  // Tap a bubble to pop it
  space.addEventListener('pointerdown', e => {
    if (!raf) return;
    const y = e.clientY - (window.innerHeight - H), x = e.clientX;
    for (const b of bubbles) {
      if (b.live && (x - b.x) ** 2 + (y - b.y) ** 2 <= b.r * b.r) { pop(b); break; }
    }
  });
})();
