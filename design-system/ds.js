/* Behaviour for the design system page only. Runs before pixels.js so the code samples stay clean. */
const all = (s, r = document) => Array.from(r.querySelectorAll(s));

// "Copy the code" under each example, taken from the example itself so it can't go out of date.
all('[data-code]').forEach(el => {
  const copy = el.cloneNode(true);
  [copy, ...all('*', copy)].forEach(n => ['data-code', 'data-pick', 'data-ds-list', 'data-ds-compare', 'data-ds-before', 'data-close-dialog'].forEach(a => n.removeAttribute(a)));
  const holder = el.matches('.ds-row') || !el.className;
  let html = (holder ? copy.innerHTML : copy.outerHTML).replaceAll('../assets/', 'assets/').replace(/^\n+|\s+$/g, '');
  const lines = html.split('\n');
  const pad = Math.min(...lines.slice(1).filter(l => l.trim()).map(l => l.match(/^ */)[0].length));
  html = lines.map((l, i) => (i || /^ /.test(l) ? l.slice(Math.min(pad, l.match(/^ */)[0].length)) : l)).join('\n');
  const d = document.createElement('details');
  d.className = 'ds-code';
  d.innerHTML = '<summary>Show the code</summary><pre tabindex="0"></pre>';
  d.lastChild.textContent = html;
  el.after(d);
});

// Icon sheet, read from the page's own icon set
all('symbol').forEach(s => {
  const d = document.createElement('div');
  d.innerHTML = `<svg class="ico" viewBox="${s.getAttribute('viewBox')}" aria-hidden="true"><use href="#${s.id}"/></svg>${s.id}`;
  document.querySelector('[data-icons]').append(d);
});

all('[data-pick]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) all('button', g).forEach(x => x.setAttribute(g.dataset.pick || 'aria-pressed', String(x === b)));
}));

all('[data-ds-list]').forEach(g => all('.row-b', g).forEach((btn, i) => btn.addEventListener('click', () => {
  all('.row-b', g).forEach((b, j) => { b.setAttribute('aria-expanded', String(i === j)); b.closest('.row').classList.toggle('open', i === j); });
  ['.media img', '.media .tag'].forEach(s => all(s, g).forEach((el, j) => el.classList.toggle('on', i === j)));
})));

all('[data-ds-compare]').forEach(c => {
  const before = c.querySelector('[data-ds-before]');
  const size = () => { before.style.width = c.offsetWidth + 'px'; };
  size();
  addEventListener('resize', size);
  c.querySelector('input').addEventListener('input', e => c.style.setProperty('--pos', e.target.value + '%'));
});

const dialog = document.querySelector('dialog');
document.querySelector('[data-open-dialog]').addEventListener('click', () => dialog.showModal());
dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close-dialog]')) dialog.close(); });
