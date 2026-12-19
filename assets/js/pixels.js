/* Eco One: pixel dissolve on the main buttons
   ---------------------------------------------------------------
   On hover, the new colour fills the button as small square pixels. They arrive in a
   loose wave from the side the pointer came in, each fading through a few steps, so the
   fill looks like it is being "printed". On leave, they dissolve away toward the side the
   pointer left. Text and arrow colours switch halfway through.

   Use: add data-pix="#ffffff" (the fill colour) to a button or link. Optional
   data-pix-ink="#000" sets the text colour while filled. Keyboard focus fills instantly. */
(() => {
  const CELL = 9;        // pixel size in CSS px
  const DUR = 340;       // ms for the whole wave
  const FADE = 110;      // ms for one pixel to fade fully in or out
  const STEPS = 4;       // opacity steps per pixel (gives the stepped, pixel look)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('[data-pix]').forEach(el => {
    const color = el.dataset.pix;
    const canvas = document.createElement('canvas');
    canvas.className = 'pix-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    el.prepend(canvas);
    el.classList.add('pix');
    if (el.dataset.pixInk) el.style.setProperty('--pix-ink', el.dataset.pixInk);
    const ctx = canvas.getContext('2d');

    let cols = 0, rows = 0, dpr = 1, cells = [];
    let target = 0;       // 0 = empty, 1 = filled
    let t0 = 0, raf = 0, dirX = 1;

    function layout() {
      const r = el.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(r.width * dpr);
      canvas.height = Math.ceil(r.height * dpr);
      cols = Math.ceil(r.width / CELL);
      rows = Math.ceil(r.height / CELL);
      cells = [];
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells.push({ x, y, n: Math.random(), v: 0, s: 0 });
    }

    // when each pixel starts, given the side the wave comes from
    function delayOf(c) {
      const pos = dirX > 0 ? c.x / Math.max(1, cols - 1) : 1 - c.x / Math.max(1, cols - 1);
      return (pos * 0.62 + c.n * 0.38) * (DUR - FADE);
    }

    function draw(now) {
      const t = now - t0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      let done = true, sum = 0;
      for (const c of cells) {
        const p = Math.max(0, Math.min(1, (t - delayOf(c)) / FADE));
        const q = Math.round(p * STEPS) / STEPS;          // stepped fade
        c.v = c.s + (target - c.s) * q;
        sum += c.v;
        if (p < 1) done = false;
        if (c.v <= 0) continue;
        ctx.globalAlpha = c.v;
        ctx.fillRect(c.x * CELL, c.y * CELL, CELL, CELL);
      }
      ctx.globalAlpha = 1;
      el.classList.toggle('pix-on', sum / cells.length > 0.5);
      if (!done) raf = requestAnimationFrame(draw);
      else {
        raf = 0;
        // fully filled: one solid fill avoids hairlines between pixels
        if (target === 1) { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillRect(0, 0, canvas.width, canvas.height); }
        else ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    function go(to, e) {
      if (to === target && raf) return;
      if (!cells.length || canvas.width !== Math.ceil(el.getBoundingClientRect().width * dpr)) layout();
      // the wave starts where the pointer crossed the edge
      if (e && 'clientX' in e) {
        const r = el.getBoundingClientRect();
        dirX = e.clientX < r.left + r.width / 2 ? 1 : -1;
        if (to === 0) dirX = -dirX; // leaving: dissolve toward the exit side
      }
      if (reduce.matches || (e && e.type === 'focus')) {
        target = to;
        cancelAnimationFrame(raf); raf = 0;
        cells.forEach(c => { c.v = to; });
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (to) { ctx.fillStyle = color; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        el.classList.toggle('pix-on', !!to);
        return;
      }
      cells.forEach(c => { c.s = c.v; }); // carry on from wherever each pixel is
      target = to;
      t0 = performance.now();
      if (!raf) raf = requestAnimationFrame(draw);
    }

    el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') go(1, e); });
    el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') go(0, e); });
    el.addEventListener('focus', e => { if (el.matches(':focus-visible')) go(1, e); });
    el.addEventListener('blur', () => go(0, { type: 'focus' }));
    window.addEventListener('resize', () => { cells = []; });
  });
})();
