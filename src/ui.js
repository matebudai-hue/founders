// Kis DOM-segédek és közös megjelenítő elemek.
import { CRITERIA, FOUNDERS, fmtM } from './engine.js';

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

export const fmtShort = m => m.toFixed(2).replace('.', ',');
export const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
// Belső hivatkozás; a kipróbáló mód jelzőjét megtartja.
export const link = q => location.origin + location.pathname + '?' + (params.has('demo') ? 'demo&' : '') + Object.entries(q).map(([k, v]) => v === '' ? k : k + '=' + encodeURIComponent(v)).join('&');

export const paras = list => (Array.isArray(list) ? list : [list]).map(t => h('p', {}, t));

export function founderTable(letters, highlight) {
  return h('table', { class: 'fd' },
    h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Tőke'), h('th', {}, 'Munka'), h('th', {}, 'Árbevétel'))),
    h('tbody', {}, letters.map(l => h('tr', { class: l === highlight ? 'me' : null },
      h('td', {}, l), h('td', {}, FOUNDERS[l].cap + ' M Ft'), h('td', {}, FOUNDERS[l].hours + ' óra'), h('td', {}, FOUNDERS[l].rev + ' M Ft')))));
}

export function signedM(ft) {
  if (!ft) return '±0';
  return (ft > 0 ? '+' : '−') + fmtM(Math.abs(ft)).replace(' M Ft', '') + ' M Ft';
}

export const wText = w => w ? w.join(' / ') : '–';

export function weightBar(w) {
  if (!w) return h('span', { class: 'muted' }, '–');
  return h('div', { class: 'wbar', title: CRITERIA.map((c, i) => c.label + ': ' + w[i]).join(', ') },
    w.map((x, i) => x ? h('span', { class: 'c' + i, style: `flex:${x}` }, x >= 10 ? String(x) : '') : null));
}

export function legend() {
  return h('div', { class: 'legend' }, CRITERIA.map((c, i) => h('span', {}, h('i', { class: 'c' + i }), c.label)));
}

export function legendShort() {
  return h('div', { class: 'leg' }, ['Tőke', 'Munka', 'Árbevétel', 'Egyenlő'].map((c, i) => h('span', {}, h('i', { class: 'c' + i }), c)));
}

// Párbeszédablak a böngésző saját ablakai helyett. A gombok értékével tér vissza, mégse esetén null.
export function dialog(title, body, buttons = [['Rendben', true]]) {
  return new Promise(res => {
    const done = v => { d.close(); d.remove(); res(v); };
    const d = h('dialog', { class: 'dlg' }, h('h2', {}, title), body, h('div', { class: 'actions end' }, buttons.map(([t, v, cls]) => h('button', { class: cls || (v ? 'primary' : null), onclick: () => done(typeof v === 'function' ? v() : v) }, t))));
    d.addEventListener('cancel', e => { e.preventDefault(); done(null); });
    document.body.append(d); d.showModal();
  });
}
// Egyszerű választólista: minden sor egy gomb. Mégse esetén null.
export function choose(title, items, intro, cls = '') {
  return new Promise(res => {
    const done = v => { d.close(); d.remove(); res(v); };
    const d = h('dialog', { class: 'dlg' }, h('h2', {}, title), intro ? h('p', {}, intro) : null,
      h('div', { class: 'menu ' + cls }, items.filter(Boolean).map(([t, v, sub, cls]) => h('button', { class: cls, onclick: () => done(v) }, h('b', {}, t), sub ? h('span', {}, sub) : null))),
      h('div', { class: 'actions end' }, h('button', { onclick: () => done(null) }, 'Bezárom')));
    d.addEventListener('cancel', e => { e.preventDefault(); done(null); });
    document.body.append(d); d.showModal();
  });
}
export const ask = (title, text, yes = 'Folytatom') => dialog(title, h('div', {}, [text].flat().map(t => h('p', {}, t))), [['Mégse', null], [yes, true, 'primary']]);
export async function askText(title, value = '', maxlength = 80) {
  const i = h('input', { value, maxlength, 'aria-label': title });
  setTimeout(() => i.select(), 30);
  return dialog(title, i, [['Mégse', null], ['Mentés', () => i.value.trim() || null, 'primary']]);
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
