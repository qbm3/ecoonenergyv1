/* Eco One: quote and interest forms.
   A form with data-form="quote" or "interest" is checked, sent to the bookings sheet, and replaced
   by a thank-you panel. No price is shown and no payment opens. In test mode nothing is sent. */

const CORE = ['name', 'whatsapp', 'email', 'area', 'address', 'datetime'];

/** Marks empty or wrong fields, moves to the first one, and says whether all is well. */
function checkForm(form) {
  let first = null;
  $$('.inp[name]', form).forEach(el => {
    if (el.closest('[hidden]') || el.disabled) return;
    const ok = el.checkValidity() && (!el.required || el.value.trim() !== '');
    el.setAttribute('aria-invalid', String(!ok));
    if (!ok && !first) first = el;
  });
  if (first) first.focus();
  return !first;
}
/** Clears a field's error as soon as it is right. */
function watchForm(form) {
  form.addEventListener('input', e => {
    const el = e.target;
    if (el.getAttribute('aria-invalid') === 'true' && el.checkValidity() && el.value.trim()) el.setAttribute('aria-invalid', 'false');
  });
}
/** Dates in the past can't be picked. */
$$('input[type="datetime-local"]').forEach(el => {
  const now = new Date(Date.now() + 36e5);
  el.min = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
});

/** The thank-you panel that takes the form's place. */
function showDone(form, { title, code, text, waText, waLabel }) {
  const box = document.createElement('div');
  box.className = 'bg-green text-black rounded-[18px] p-6 md:p-8 flex flex-col gap-[18px] self-start';
  box.tabIndex = -1;
  box.innerHTML = `<p class="lbl" data-d="lbl"></p><h2 class="hd text-[32px] md:text-[38px] leading-[1.05]" data-d="title"></h2>
    <p class="text-base leading-[1.6] text-green-ink" data-d="text"></p>
    <a class="btn btn-blk self-start" target="_blank" rel="noopener" data-d="wa"></a>`;
  $('[data-d="lbl"]', box).textContent = CONFIG.TEST_MODE ? 'Preview, nothing was sent' : code ? 'Your code: ' + code : 'Saved';
  $('[data-d="title"]', box).textContent = title;
  $('[data-d="text"]', box).textContent = text;
  const wa = $('[data-d="wa"]', box);
  wa.textContent = waLabel;
  wa.href = waLink(waText + (code ? ` My code is ${code}.` : ''));
  form.replaceWith(box);
  box.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}

/** Everything typed or ticked, as [label, answer] pairs for the sheet. */
function answers(form) {
  const out = [];
  const seen = new Set();
  $$('[name]', form).forEach(el => {
    if (CORE.includes(el.name) || seen.has(el.name) || el.closest('[hidden]')) return;
    seen.add(el.name);
    const set = el.closest('fieldset');
    const label = set ? set.dataset.label : $(`label[for="${el.id}"]`, form).textContent;
    const value = new FormData(form).getAll(el.name).map(v => String(v).trim()).filter(Boolean).join(', ');
    if (value) out.push([label, value]);
  });
  return out;
}
const equipmentOf = form => $$('[data-eq]', form).filter(b => b.checked).map(b => {
  const row = b.closest('.eq');
  return { item: b.dataset.eq, qty: Number($('[data-eq-qty]', row).value) || 1, watts: Number($('[data-eq-watts]', row).value) || 0 };
});

// Away from the live site, every form says that it is a preview.
if (CONFIG.TEST_MODE) {
  $$('[data-form], [data-car]').forEach(form => {
    const p = document.createElement('p');
    p.className = 'bg-white text-black rounded-md px-3 py-2 text-[13px] text-center';
    p.textContent = 'Preview: this form sends nothing and takes no payment.';
    $('button[type="submit"]', form).before(p);
  });
}

$$('[data-form]').forEach(form => {
  const interest = form.dataset.form === 'interest';
  const note = $('[data-form-note]', form);
  const button = $('button[type="submit"]', form);
  const label = $('[data-submit-label]', form);
  watchForm(form);

  // "Say what" boxes appear only when "Other" is picked.
  const others = () => $$('[data-other-for]', form).forEach(box => {
    const el = form.elements[box.dataset.otherFor];
    box.hidden = !el || el.value !== 'Other';
  });
  form.addEventListener('change', others);
  others();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    note.textContent = '';
    if (!checkForm(form)) { note.textContent = 'Please check the fields marked in red.'; return; }
    const equipment = equipmentOf(form);
    if ($('[data-eq]', form) && !equipment.length) {
      note.textContent = 'Please tick at least one item you want to power.';
      $('[data-eq]', form).focus();
      return;
    }

    const value = n => (form.elements[n] ? form.elements[n].value.trim() : '');
    const service = form.dataset.service;
    const request = { service, details: answers(form), equipment, hours: value('hours') };
    CORE.forEach(n => { request[n] = value(n); });

    const old = label.textContent;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = 'Sending\u2026';
    try {
      const d = CONFIG.TEST_MODE ? {} : await bookingsApi(null, { action: form.dataset.form, request });
      if (interest) {
        showDone(form, {
          title: service === 'Membership' ? 'You\u2019re on the waitlist.' : 'We\u2019ve noted your interest.',
          text: `We\u2019ll message you on WhatsApp when ${service} opens. There is nothing to pay.`,
          waText: `Hi Eco One, I registered interest in ${service}.`, waLabel: 'Ask us something',
        });
      } else {
        showDone(form, {
          title: 'We have your request.', code: d.ref,
          text: 'We\u2019ll check the job and reply on WhatsApp with a price. You pay only after you accept it. Photos help us price it, so send them over if you have some.',
          waText: `Hi Eco One, I just asked for a quote: ${service}.`, waLabel: 'Send photos on WhatsApp',
        });
      }
    } catch (err) {
      note.textContent = `${err.message || 'Something went wrong'}. Please try again or chat with us on WhatsApp.`;
      button.disabled = false;
      button.setAttribute('aria-busy', 'false');
      label.textContent = old;
    }
  });
});

// The fleet quote form picks up what was typed in the car booking form.
const fleetForm = $('[data-form="quote"][data-service="Business"]');
if (fleetForm) {
  const typed = JSON.parse(sessionStorage.getItem('eco-typed') || '{}');
  Object.entries(typed).forEach(([n, v]) => { if (v && fleetForm.elements[n]) fleetForm.elements[n].value = v; });
  sessionStorage.removeItem('eco-typed');
}
