// Kis DOM-segédek és közös megjelenítő elemek.
import { CRITERIA, FOUNDERS, shares, fmtM, weightSum } from './engine.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const paras = list => (Array.isArray(list) ? list : [list]).map(t => h('p', {}, t));

export function founderTable(letters, highlight) {
  return h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Alapító'), h('th', {}, 'Tőke (M Ft)'), h('th', {}, 'Munka (óra)'), h('th', {}, 'Árbevétel (M Ft)'))),
    h('tbody', {}, letters.map(l => h('tr', { class: l === highlight ? 'me' : null },
      h('td', {}, l), h('td', {}, FOUNDERS[l].cap), h('td', {}, FOUNDERS[l].hours), h('td', {}, FOUNDERS[l].rev)))));
}

export function shareTable(w, n, letters, highlight, compare) {
  const valid = weightSum(w) === 100;
  const s = valid ? shares(w, n) : null;
  const c = compare && weightSum(compare) === 100 ? shares(compare, n) : null;
  return h('table', { class: 'data shares' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Alapító'), h('th', {}, 'Részesedés'), c ? h('th', {}, 'Változás') : null)),
    h('tbody', {}, letters.map(l => h('tr', { class: l === highlight ? 'me' : null },
      h('td', {}, l + (l === highlight ? ' (te)' : '')),
      h('td', {}, s ? fmtM(s[l]) : '–'),
      c ? h('td', {}, s ? signedM(s[l] - c[l]) : '–') : null))));
}

export function signedM(ft) {
  if (!ft) return '±0';
  return (ft > 0 ? '+' : '−') + fmtM(Math.abs(ft)).replace(' M Ft', '') + ' M Ft';
}

export const wText = w => w ? w.join(' / ') : '–';

export function weightBar(w) {
  if (!w) return h('span', { class: 'muted' }, '–');
  return h('div', { class: 'wbar', title: CRITERIA.map((c, i) => c.label + ': ' + w[i]).join(', ') },
    w.map((x, i) => x ? h('span', { class: 'c' + i, style: `flex:${x}` }, x >= 8 ? String(x) : '') : null));
}

export function legend() {
  return h('div', { class: 'legend' }, CRITERIA.map((c, i) => h('span', {}, h('i', { class: 'c' + i }), c.label)));
}

// Súlybeállító: négy csúszka számmezővel, élő összeggel.
export function weightEditor({ value, onChange, disabled }) {
  const w = (value || [25, 25, 25, 25]).slice();
  const box = h('div', { class: 'weights' });
  const sumEl = h('div', { class: 'sum' });
  const rows = CRITERIA.map((c, i) => {
    const range = h('input', { type: 'range', min: 0, max: 100, step: 1, value: w[i], disabled, 'aria-label': c.label });
    const num = h('input', { type: 'number', min: 0, max: 100, step: 1, inputmode: 'numeric', value: w[i], disabled, 'aria-label': c.label + ' pont' });
    const set = (v, src) => {
      let x = Math.round(Number(v));
      if (!Number.isFinite(x)) x = 0;
      x = Math.max(0, Math.min(100, x));
      w[i] = x;
      if (src !== range) range.value = x;
      if (src !== num) num.value = x;
      paintSum();
      onChange?.(w.slice());
    };
    range.addEventListener('input', () => set(range.value, range));
    num.addEventListener('input', () => { if (num.value !== '') set(num.value, num); });
    num.addEventListener('blur', () => { if (num.value === '') set(0); });
    return h('div', { class: 'wrow' }, h('label', {}, h('i', { class: 'c' + i }), c.label), range, num);
  });
  function paintSum() {
    const s = weightSum(w);
    sumEl.className = 'sum ' + (s === 100 ? 'ok' : 'bad');
    sumEl.textContent = s === 100 ? 'Összesen 100 pont ✓' : s < 100 ? `Még ${100 - s} pontot oszthatsz el` : `${s - 100} ponttal több a 100-nál`;
  }
  paintSum();
  box.append(...rows, sumEl);
  box.getValue = () => w.slice();
  return box;
}

export function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

export function qrSvg(text, cell = 6) {
  if (!window.qrcode) return h('div', {}, text);
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return h('div', { class: 'qr', html: qr.createSvgTag({ cellSize: cell, margin: 8, scalable: true, alt: 'Belépési QR-kód' }) });
}

export function download(name, text, type = 'text/csv;charset=utf-8') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}
