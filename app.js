(() => {
  'use strict';

  const FULL_SHIFT = 11;   // часов в полной смене
  const PICK_OUTSOURCE = 11;
  const PICK_STAFF = 6;
  const KEY = 'shifts-v1';
  const RATE_KEY = 'last-rate';

  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const keyOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

  let shifts = {};
  try { shifts = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { shifts = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(shifts)); } catch (e) {} };

  const now = new Date();
  let view = { y: now.getFullYear(), m: now.getMonth() };
  let editing = null;

  /* ---------- расчёты ---------- */
  function hoursBetween(start, end) {
    if (!start || !end) return 0;
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins <= 0) mins += 24 * 60; // смена через полночь
    return mins / 60;
  }

  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };

  function calc(s) {
    const hours = hoursBetween(s.start, s.end);
    const paidHours = Math.min(hours, FULL_SHIFT);
    const shiftPay = s.rate / FULL_SHIFT * paidHours;

    const x = s.extras || {};
    let extraHours = 0, hoursPay = 0, picksPay = 0, bonusPay = 0;
    if (x.on) {
      if (x.hoursOn) { extraHours = num(x.hours); hoursPay = s.rate / FULL_SHIFT * extraHours; }
      if (x.pblOn) picksPay = num(x.picks) * (x.type === 'staff' ? PICK_STAFF : PICK_OUTSOURCE);
      if (x.bonusOn) bonusPay = num(x.bonus);
    }
    const extraPay = hoursPay + picksPay + bonusPay;
    return { hours, shiftPay, extraHours, extraPay, hasExtra: extraPay > 0 || extraHours > 0 };
  }

  const fmtNum = n => (Math.round(n * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const fmtMoney = n => fmtNum(n) + ' ₽';

  /* ---------- календарь ---------- */
  function render() {
    const { y, m } = view;
    $('monthTitle').textContent = new Date(y, m, 1)
      .toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

    const first = (new Date(y, m, 1).getDay() + 6) % 7; // понедельник = 0
    const days = new Date(y, m + 1, 0).getDate();
    const grid = $('grid');
    grid.innerHTML = '';

    for (let i = 0; i < first; i++) grid.insertAdjacentHTML('beforeend', '<div class="day empty"></div>');

    let count = 0, hours = 0, shiftSum = 0, extraSum = 0;
    for (let d = 1; d <= days; d++) {
      const k = keyOf(y, m, d);
      const s = shifts[k];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day';
      b.textContent = d;
      if (y === now.getFullYear() && m === now.getMonth() && d === now.getDate()) b.classList.add('today');
      if (s) {
        const c = calc(s);
        b.classList.add('work');
        if (c.hasExtra) b.classList.add('extra');
        count++; hours += c.hours + c.extraHours; shiftSum += c.shiftPay; extraSum += c.extraPay;
      }
      b.addEventListener('click', () => openSheet(k));
      grid.appendChild(b);
    }

    $('sCount').textContent = count;
    $('sHours').textContent = fmtNum(hours);
    $('sShift').textContent = fmtMoney(shiftSum);
    $('sExtra').textContent = fmtMoney(extraSum);
    $('sTotal').textContent = fmtMoney(shiftSum + extraSum);
  }

  /* ---------- форма ---------- */
  const toggle = (id, on) => { $(id).hidden = !on; };

  function syncVisibility() {
    const on = $('extrasOn').checked;
    toggle('extras', on);
    toggle('hoursBox', on && $('hoursOn').checked);
    toggle('pblBox', on && $('pblOn').checked);
    toggle('bonusBox', on && $('bonusOn').checked);
  }

  function readForm() {
    return {
      rate: num($('rate').value),
      start: $('start').value,
      end: $('end').value,
      extras: {
        on: $('extrasOn').checked,
        hoursOn: $('hoursOn').checked, hours: $('hours').value,
        pblOn: $('pblOn').checked, picks: $('picks').value,
        type: $('staff').checked ? 'staff' : 'outsource',
        bonusOn: $('bonusOn').checked, bonus: $('bonus').value
      }
    };
  }

  function updatePreview() {
    const c = calc(readForm());
    $('preview').innerHTML =
      `<span>Отработано: <b>${fmtNum(c.hours)} ч</b></span><span>За смену: <b>${fmtMoney(c.shiftPay)}</b></span>`;
  }

  function openSheet(k) {
    editing = k;
    const s = shifts[k];
    const [y, m, d] = k.split('-').map(Number);
    $('sheetTitle').textContent = new Date(y, m - 1, d)
      .toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

    const lastRate = localStorage.getItem(RATE_KEY) || '';
    $('rate').value = s ? s.rate : lastRate;
    $('start').value = s ? s.start : '08:00';
    $('end').value = s ? s.end : '19:00';

    const x = (s && s.extras) || {};
    $('extrasOn').checked = !!x.on;
    $('hoursOn').checked = !!x.hoursOn;   $('hours').value = x.hours || '';
    $('pblOn').checked = !!x.pblOn;       $('picks').value = x.picks || '';
    $('staff').checked = x.type === 'staff';
    $('outsource').checked = x.type !== 'staff';
    $('bonusOn').checked = !!x.bonusOn;   $('bonus').value = x.bonus || '';

    $('del').hidden = !s;
    syncVisibility();
    updatePreview();
    $('overlay').hidden = false;
  }

  const closeSheet = () => { $('overlay').hidden = true; editing = null; };

  /* ---------- события ---------- */
  $('prev').onclick = () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } render(); };
  $('next').onclick = () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } render(); };
  $('close').onclick = closeSheet;
  $('overlay').addEventListener('click', e => { if (e.target === $('overlay')) closeSheet(); });

  ['extrasOn', 'hoursOn', 'pblOn', 'bonusOn'].forEach(id =>
    $(id).addEventListener('change', () => { syncVisibility(); updatePreview(); }));

  // Аутсорс / Штат — взаимоисключающие галочки
  $('outsource').addEventListener('change', () => { $('staff').checked = !$('outsource').checked; if (!$('staff').checked) $('outsource').checked = true; });
  $('staff').addEventListener('change', () => { $('outsource').checked = !$('staff').checked; if (!$('outsource').checked) $('staff').checked = true; });

  ['rate', 'start', 'end', 'hours', 'picks', 'bonus'].forEach(id =>
    $(id).addEventListener('input', updatePreview));

  $('form').addEventListener('submit', e => {
    e.preventDefault();
    if (!editing) return;
    const data = readForm();
    shifts[editing] = data;
    try { localStorage.setItem(RATE_KEY, data.rate); } catch (err) {}
    save();
    closeSheet();
    render();
  });

  $('del').onclick = () => {
    if (editing && confirm('Удалить смену?')) {
      delete shifts[editing];
      save();
      closeSheet();
      render();
    }
  };

  /* ---------- старт ---------- */
  const names = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  $('dow').innerHTML = names.map(n => `<span>${n}</span>`).join('');
  render();
})();
