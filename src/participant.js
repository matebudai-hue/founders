// Résztvevői felület (telefon): fent az asztal, alul a teendő.
import { h, paras, founderTable, weightBar, legendShort, toast, fmtShort, link, params } from './ui.js';
import { TEXT } from './texts.js';
import { isValidWeights, fmtM, fmtNum, makeId, weightSum } from './engine.js';
import { createStage, moneyM } from './table.js';

const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* nincs tárhely */ } } };
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* nincs tárhely */ } }, del: k => { try { localStorage.removeItem(k); } catch { /* nincs tárhely */ } } };
const SHORT = ['Befektetett tőke', 'Elvégzett munka', 'Hozott árbevétel', 'Egyenlő rész'];

export async function startParticipant(store, root, code) {
  code = (code || '').toUpperCase().trim();
  // Kipróbáló módban egy böngészőben több résztvevő is lehet, ezért laponként külön azonosító kell.
  const ids = store.kind === 'demo' ? ss : ls;
  const pidKey = 'founders.pid.' + code;

  document.body.classList.add('play');
  const stage = createStage();
  const chip = h('button', { class: 'chip hide' }), over = h('div', { class: 'over hide' });
  const panel = h('main', { class: 'sheet' });
  stage.el.append(chip, over);
  root.replaceChildren(stage.el, panel);
  addEventListener('resize', (() => { let w = innerWidth; return () => { if (innerWidth !== w) { w = innerWidth; fit(); } else stage.place(); }; })());

  const go = (label, onclick, attrs = {}) => h('button', { class: 'go', onclick, ...attrs }, label);
  stage.plate('closed');
  show(h('h1', {}, 'Alapítók'), h('p', {}, 'Kapcsolódás…'));
  await store.init();
  const pid = code ? ids.get(pidKey) : null;
  if (!code || !pid) { joinScreen(); return; }

  let view = null, me = null, screenKey = null, screen = null;
  const drafts = {}, timers = {};
  const err = e => console.error(e);
  store.watchView(code, pid, v => { view = v; render(); }, err);
  store.watchPlayer(code, pid, p => {
    if (p === null) { ids === ls ? ls.del(pidKey) : ss.set(pidKey, ''); location.reload(); return; }
    me = p; render();
  }, err);
  setInterval(() => store.updatePlayer(code, pid, {}).catch(() => {}), 60_000);

  // ---------- panel ----------
  function show(...kids) {
    sheet();
    panel.replaceChildren(...kids.flat(Infinity).filter(Boolean));
    fit(); panel.scrollTop = 0;
  }
  function fit() {
    if (innerWidth <= 820) {
      const H = innerHeight; panel.style.height = 'auto';
      const ph = Math.min(Math.round(H * (H < 720 ? .64 : .56)), Math.max(panel.scrollHeight, Math.round(H * .26)));
      panel.style.height = ph + 'px'; stage.el.style.bottom = ph - 20 + 'px';
    } else { panel.style.height = ''; stage.el.style.bottom = ''; }
    stage.place();
  }
  // Előhívható adatlap a kép fölött: döntés közben is kéznél van.
  function sheet(label, content) {
    chip.classList.toggle('hide', !label); over.classList.add('hide'); if (!label) return;
    chip.textContent = label; over.replaceChildren(...[content()].flat().filter(Boolean));
    chip.onclick = () => { chip.textContent = over.classList.toggle('hide') ? label : 'Bezárom'; };
  }

  // ---------- belépés ----------
  function joinScreen() {
    const codeIn = h('input', { value: code, placeholder: 'Például K7M2QP', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off', id: 'kod' });
    const nameIn = h('input', { maxlength: 14, autocomplete: 'nickname', id: 'nev' });
    const msg = h('p', { class: 'error', role: 'alert' });
    const btn = go('Belépek', join);
    const enter = e => { if (e.key === 'Enter') join(); };
    codeIn.addEventListener('keydown', enter); nameIn.addEventListener('keydown', enter);
    show(h('h1', {}, 'Alapítók'), code ? null : h('label', {}, 'Foglalkozáskód', codeIn),
      h('label', {}, 'Hogy hívnak? A csoportod és a tréner látja.', nameIn), msg, btn);
    async function join() {
      const c = (code || codeIn.value).toUpperCase().trim(), nm = nameIn.value.trim();
      if (c.length !== 6) { msg.textContent = 'A foglalkozáskód hat karakter.'; return; }
      if (!nm) { msg.textContent = 'Írj be egy nevet vagy becenevet.'; return; }
      btn.disabled = true; msg.textContent = '';
      const id = makeId();
      try { await store.joinPlayer(c, id, nm); ids.set('founders.pid.' + c, id); location.replace(link({ j: c })); }
      catch (e) { console.error(e); code = ''; joinScreen(); panel.querySelector('.error').textContent = 'Nem sikerült belépni. Ellenőrizd a kódot, vagy szólj a trénernek.'; }
    }
  }

  // ---------- piszkozat és beküldés ----------
  const strip = s => { const { n, submitted, ...rest } = s; return rest; };
  const dk = key => `founders.draft.${code}.${pid}.${key}`;
  function saveDraft(key, value) {
    drafts[key] = value; ls.set(dk(key), JSON.stringify(value)); clearTimeout(timers[key]);
    timers[key] = setTimeout(() => { store.updatePlayer(code, pid, { ['sub.' + key]: { ...value, n: me?.sub?.[key]?.n || 0, submitted: false } }).catch(err); }, key[0] === 'G' ? 350 : 900);
  }
  function draftOf(key, fallback) {
    if (drafts[key]) return drafts[key];
    const s = me?.sub?.[key];
    if (s && !s.submitted) return (drafts[key] = { ...fallback, ...strip(s) });
    try { const l = JSON.parse(ls.get(dk(key))); if (l) return (drafts[key] = l); } catch { /* nincs piszkozat */ }
    // Visszanyitott beküldésnél a korábbi válaszból indul.
    if (s && (view?.reopened || []).includes(key)) return (drafts[key] = { ...fallback, ...strip(s) });
    return (drafts[key] = fallback);
  }
  async function submit(key, value, btn) {
    clearTimeout(timers[key]); if (btn) btn.disabled = true;
    const n = Math.max(me?.sub?.[key]?.n || 0, view?.reopenN?.[key] || 0) + 1;
    try { await store.updatePlayer(code, pid, { ['sub.' + key]: { ...value, n, submitted: true } }); delete drafts[key]; ls.del(dk(key)); setStep(key, 0); }
    catch (e) { err(e); toast('Nem sikerült beküldeni. Próbáld újra.'); if (btn) btn.disabled = false; }
  }
  function status(key) {
    if (view?.accepted?.[key]) return 'accepted';
    const s = me?.sub?.[key];
    return s?.submitted && (s.n || 0) > (view?.reopenN?.[key] || 0) ? 'pending' : 'open';
  }
  const sk = key => `founders.step.${code}.${pid}.${key}`;
  const getStep = key => Number(ss.get(sk(key))) || 0;
  const setStep = (key, v) => ss.set(sk(key), v);

  // ---------- képernyőválasztás ----------
  function currentScreen() {
    if (!view || !me) return 'loading';
    if (view.removed) return 'removed';
    if (!view.inGroup) return 'nogroup';
    const reo = (view.reopened || []).find(k => status(k) !== 'accepted');
    if (reo) return reo;
    return { F0: 'wait0', F1: 'D1', F2: 'G2', F3: 'D3', F4: 'weak', F5: 'G4', F6: 'est', F7: 'debrief', F8: 'transfer', F9: 'end' }[view.phase] || 'wait0';
  }
  function render() {
    if (!view && !me) return;
    const id = currentScreen(), g = view?.group;
    if (g) { stage.setN(g.n); stage.setMe(view.role || 'A'); }
    const key = JSON.stringify([id, id === 'loading' ? 0 : status(id), g?.isScribe, view?.role, g?.n, view?.showSummary, view?.D2?.w, view?.D4?.w, (view?.reopened || []).includes(id)]);
    if (key === screenKey) { screen?.update?.(); return; }
    screenKey = key; screen = null; stage.envelope(false, false); stage.dark(0);
    screen = SCREENS[id]?.() || null;
  }
  const alive = k => screenKey === k;
  const wait = (title, text, plate, w) => { stage.plate(plate); stage.deal(w || null); show(h('h2', {}, title), text ? h('p', {}, text) : null, h('p', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))); };
  const sent = (key, plate, w) => status(key) === 'pending' ? (wait('Beküldve', 'Pillanat, még rögzítjük.', plate, w), true) : status(key) === 'accepted' ? (wait('Köszönjük, megkaptuk', 'Várd meg a többieket. A tréner indítja a következő lépést.', plate, w), true) : false;

  // ---------- pontelosztó ----------
  // Nincs előre beállított érték és automatikus kiegyenlítés: a kiosztatlan pénz középen vár.
  function weights(w, onChange, highlight) {
    const n = view.group.n, L = view.group.letters;
    const left = () => 100 - weightSum(w);
    const msg = h('p', { class: 'left', role: 'status' });
    const cells = L.map(l => h('span'));
    const outs = [], ins = [];
    const rows = SHORT.map((c, i) => {
      const out = h('output'), inp = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': c, 'data-k': i });
      outs.push(out); ins.push(inp);
      inp.addEventListener('input', () => {
        const max = w[i] + left(), v = Math.min(Number(inp.value), max), over100 = Number(inp.value) > max;
        w[i] = v; paint(); if (over100) msg.textContent = 'Elfogyott. Előbb vegyél el máshonnan.';
        stage.deal(w); onChange(w);
      });
      return h('label', { class: 'sl', style: `--c:var(--k${i})` }, c, out, inp);
    });
    function paint() {
      const m = moneyM(w, n), l = left();
      ins.forEach((e, i) => { outs[i].textContent = w[i]; e.value = w[i]; e.style.setProperty('--p', w[i] + '%'); });
      cells.forEach((c, i) => { c.textContent = fmtShort(m[i]); });
      msg.textContent = l ? `Még ${l} pontod van` : 'Mind a 100 pontot elosztottad'; msg.classList.toggle('ok', !l);
    }
    paint(); stage.deal(w);
    return [msg, h('div', {}, rows), h('div', { class: 'sh', style: `--n:${n}` }, L.map((l, i) => h('div', { class: l === highlight ? 'me' : null }, h('b', {}, l), cells[i])))];
  }
  const dataSheet = me2 => founderTable(view.group.letters, me2);

  function textStep(key, d, { title, question, back, send, label }) {
    const ta = h('textarea', { maxlength: 1000, 'aria-label': title, value: d.text || '' });
    const btn = go(label || 'Beküldöm', () => send(btn), { disabled: !(d.text || '').trim() });
    ta.addEventListener('input', () => { d.text = ta.value; saveDraft(key, d); btn.disabled = !d.text.trim(); });
    show(h('h2', {}, title), h('p', {}, question), ta, h('button', { class: 'alt', onclick: back }, 'Vissza az elosztáshoz'), h('p', { class: 'note' }, 'Beküldés után csak a tréner tudja visszanyitni.'), btn);
  }

  // ---------- képernyők ----------
  const SCREENS = {
    loading() { show(h('h2', {}, 'Kapcsolódás…')); },
    removed() { stage.plate('closed'); show(h('h2', {}, 'Kikerültél a foglalkozásból'), h('p', {}, 'Ha tévedés történt, szólj a trénernek.')); },
    nogroup() { stage.names([me?.name || '']); wait(`Szia, ${me?.name || ''}!`, 'A tréner hamarosan csoportokba oszt titeket.', 'closed'); },
    wait0() {
      const up = () => stage.names(view.group.members || [me.name]);
      up(); wait(view.group.name, 'Ez a ti dobozotok. A tréner jelzésére kinyílik.', 'closed'); stage.preload(); return { update: up };
    },

    D1() {
      const key = 'D1', k0 = screenKey, mine = view.mine.D1?.w || me.sub?.D1?.w;
      if (sent(key, 'open', mine)) return null;
      const n = view.group.n, d = draftOf(key, { w: [0, 0, 0, 0], text: '' });
      const steps = [
        async () => { stage.names(view.group.members || []); stage.plate('closed'); stage.deal(null); await stage.film('box'); if (alive(k0)) at(1); },
        () => { stage.plate('open'); stage.deal(null); show(h('h2', {}, 'Tanácsadói feladat'), ...paras(TEXT.consultantShort(n)), go('Lássuk az adatokat', () => at(2))); },
        () => { stage.plate('open'); stage.deal(null); show(h('h2', {}, 'Ki mit tett bele?'), dataSheet(), h('p', {}, TEXT.mechanismShort), go('Elosztom a pénzt', () => at(3))); },
        () => { stage.plate('open'); const b = go('Ez a javaslatom', () => at(4), { disabled: !isValidWeights(d.w) }); show(h('h2', {}, 'Mi alapján osszák el?'), weights(d.w, () => { saveDraft(key, d); b.disabled = !isValidWeights(d.w); }), b); sheet('Adatok', () => dataSheet()); },
        () => { stage.plate('open'); stage.deal(d.w); textStep(key, d, { title: 'Miért így?', question: 'Mire alapoztad? Egy-két mondat elég.', back: () => at(3), send: b => submit(key, { w: d.w, text: d.text.trim() }, b) }); },
      ];
      const at = i => { setStep(key, i); steps[i](); };
      at((view.reopened || []).includes(key) ? 3 : getStep(key));
      return null;
    },

    G2() { return groupScreen('G2'); },
    G4() { return groupScreen('G4'); },

    D3() {
      const key = 'D3', k0 = screenKey, g = view.group, role = view.role;
      if (sent(key, 'read', view.mine.D3?.w || me.sub?.D3?.w)) return null;
      const prop = view.D2?.w || [25, 25, 25, 25], own = moneyM(prop, g.n)[g.letters.indexOf(role)];
      const d = draftOf(key, { w: prop.slice(), text: '' });
      const steps = [
        async () => { stage.plate('open'); stage.deal(null); await stage.film('sit'); if (alive(k0)) at(1); },
        () => { stage.plate('read'); stage.deal(null); stage.envelope(true, false); show(h('h2', {}, 'Megérkezett a javaslat'), ...paras(TEXT.founderShort), go('Kinyitom a borítékot', () => at(2))); },
        () => {
          stage.plate('read'); stage.envelope(true, true); stage.deal(prop);
          show(h('h1', {}, role ? `Te vagy ${role} alapító` : 'Nincs alapítói szereped'),
            role ? h('div', { class: 'num1' }, view.D2 ? 'A tanácsadók javaslata szerint neked járna' : 'Közös javaslat nem érkezett, egyenlő súlyokkal neked járna', h('b', {}, fmtShort(own) + ' M Ft')) : h('p', {}, 'Szólj a trénernek, ad neked szerepet.'),
            dataSheet(role), go('Meghozom a döntésem', () => at(3)));
        },
        () => {
          stage.plate('read'); stage.envelope(true, true);
          const b = go('Ez a döntésem', () => at(4), { disabled: !isValidWeights(d.w) });
          show(h('h2', {}, 'A te döntésed'), h('p', {}, 'Elfogadhatod a javaslatot, vagy módosíthatod.'), weights(d.w, () => { saveDraft(key, d); b.disabled = !isValidWeights(d.w); }, role), b);
          sheet('Adatok', () => [dataSheet(role), view.D2 ? h('div', { class: 'prop' }, h('p', {}, 'A tanácsadók javaslata'), weightBar(view.D2.w), h('p', { class: 'q' }, view.D2.text)) : null]);
        },
        () => { stage.plate('read'); stage.envelope(true, true); stage.deal(d.w); textStep(key, d, { title: 'Miért így?', question: 'Hogyan indokolnád a többi alapítónak?', back: () => at(3), send: b => submit(key, { w: d.w, text: d.text.trim() }, b) }); },
      ];
      const at = i => { setStep(key, i); steps[i](); };
      at((view.reopened || []).includes(key) ? 3 : getStep(key));
      return null;
    },

    weak() {
      const mine = view.mine.D3;
      if (sent('weak', 'read', mine?.w)) return null;
      stage.plate('read'); stage.deal(mine?.w || view.D2?.w || null);
      const d = draftOf('weak', { a: '', b: '' });
      const f = k => h('textarea', { maxlength: 500, rows: 2, value: d[k], oninput: e => { d[k] = e.target.value; saveDraft('weak', d); btn.disabled = !d.a.trim(); } });
      const btn = go('Leírtam', () => submit('weak', { a: d.a.trim(), b: d.b.trim() }, btn), { disabled: !d.a.trim() });
      show(h('h2', {}, 'Mielőtt tárgyaltok'), h('p', {}, TEXT.weak), h('label', {}, 'Első gyenge pont', f('a')), h('label', {}, 'Második gyenge pont', f('b')), btn);
      if (mine) sheet('A döntésem', () => [weightBar(mine.w), h('p', { class: 'q' }, mine.text)]);
      return null;
    },

    est() {
      stage.deal(null);
      if (sent('est', 'top')) return null;
      stage.plate('top');
      const d = draftOf('est', { others: null, self: null });
      const inp = (k, label) => {
        const out = h('output', {}, d[k] ?? '?');
        const i = h('input', { type: 'range', min: 0, max: 100, step: 5, value: d[k] ?? 0, 'aria-label': label });
        const up = () => i.style.setProperty('--p', (d[k] ?? 0) + '%'); up();
        const set = () => { d[k] = Number(i.value); out.textContent = d[k]; up(); saveDraft('est', d); btn.disabled = d.others == null || d.self == null; };
        i.addEventListener('input', set); i.addEventListener('click', set);
        return h('label', { class: 'sl', style: '--c:var(--red)' }, label, out, i, h('span', { class: 'ends' }, h('span', {}, 'Semmit'), h('span', {}, 'Mindet')));
      };
      const btn = go('Beküldöm a becslésem', () => submit('est', { others: d.others, self: d.self }, btn), { disabled: d.others == null || d.self == null });
      show(h('h2', {}, 'Becslés'), h('p', {}, TEXT.estimateShort), inp('others', 'A csoporttársaim átlagosan'), inp('self', 'Én'), btn);
      return null;
    },

    debrief() {
      if (!view.showSummary) { wait('Nézzük együtt a kivetítőn', 'Tedd le a telefont egy kicsit.', 'top'); return null; }
      return summary(() => wait('Nézzük együtt a kivetítőn', null, 'top'), 'Megnéztem');
    },

    transfer() {
      stage.plate('door'); stage.deal(null);
      if (status('transfer') !== 'open') { closing('Köszönjük, megkaptuk'); return null; }
      const d = draftOf('transfer', { situation: '', tool: null, text: '' });
      const ok = () => d.situation.trim() && d.tool != null;
      const sit = h('textarea', { maxlength: 500, rows: 2, value: d.situation, placeholder: 'Például a jövő évi bónuszok', oninput: () => { d.situation = sit.value; saveDraft('transfer', d); btn.disabled = !ok(); } });
      const opts = TEXT.toolCards.map(([t, s], i) => h('button', { class: 'opt', 'aria-pressed': String(d.tool === i), onclick: () => { d.tool = i; opts.forEach((o, j) => o.setAttribute('aria-pressed', String(i === j))); saveDraft('transfer', d); btn.disabled = !ok(); } }, h('b', {}, t), s));
      const btn = go('Beküldöm', () => submit('transfer', { situation: d.situation.trim(), tool: d.tool, text: '' }, btn), { disabled: !ok() });
      show(h('h2', {}, 'Mit viszel magaddal?'), h('label', {}, TEXT.transferSituation, sit), h('p', {}, TEXT.transferTool), ...opts, btn);
      return null;
    },
    end() { stage.plate('door'); stage.deal(null); stage.dark(.72); closing(`Köszönjük, ${me.name}!`); return null; },
  };

  function closing(title) {
    const t = view.mine.transfer || me.sub?.transfer;
    show(h('h1', {}, title), t ? h('blockquote', {}, h('b', {}, 'Ezt viszed magaddal'), `${t.situation}: ${TEXT.tools[t.tool].toLowerCase()}`) : null,
      h('p', {}, 'Lui már az ajtónál vár.'),
      view.showSummary && view.summary ? h('button', { class: 'alt', onclick: () => summary(() => { stage.plate('door'); stage.deal(null); if (view.phase === 'F9') stage.dark(.72); closing(title); }, 'Bezárom') }, 'Megnézem a saját eredményem') : null);
  }

  function groupScreen(key) {
    const g = view.group, meeting = key === 'G4', plate = meeting ? 'meet' : 'open', role = meeting ? view.role : null;
    const title = meeting ? 'Taggyűlés' : 'A csoport közös javaslata';
    stage.plate(plate);
    const mineCard = () => meeting
      ? [dataSheet(role), view.mine.weak ? h('div', { class: 'prop' }, h('p', {}, 'A gyenge pontjaim'), h('p', { class: 'q' }, view.mine.weak.a), view.mine.weak.b ? h('p', { class: 'q' }, view.mine.weak.b) : null) : null]
      : [dataSheet(), view.mine.D1 ? h('div', { class: 'prop' }, h('p', {}, 'Az én javaslatom'), weightBar(view.mine.D1.w), h('p', { class: 'q' }, view.mine.D1.text)) : null];
    if (status(key) === 'accepted') {
      const fin = meeting ? view.D4 : view.D2; stage.deal(fin?.w || null);
      const own = role && fin ? moneyM(fin.w, g.n)[g.letters.indexOf(role)] : null;
      show(h('h2', {}, meeting ? 'Megszületett a döntés' : 'Ez a közös javaslatotok'), fin ? [legendShort(), weightBar(fin.w)] : null, fin?.text ? h('p', { class: 'q' }, fin.text) : null,
        own != null ? h('div', { class: 'num1' }, `${role} alapító része`, h('b', {}, fmtShort(own) + ' M Ft')) : null, h('p', { class: 'note' }, 'A tréner indítja a következő lépést.'));
      return null;
    }
    if (status(key) === 'pending') { wait('Beküldve', 'Pillanat, még rögzítjük.', plate, me.sub[key].w); return null; }
    if (g.isScribe) {
      const d = draftOf(key, { w: meeting ? (view.D2?.w || [25, 25, 25, 25]).slice() : [0, 0, 0, 0], text: '' });
      const edit = () => {
        const b = go(meeting ? 'Ezt döntöttük közösen' : 'Ebben állapodtunk meg', () => meeting ? submit(key, { w: d.w }, b) : why(), { disabled: !isValidWeights(d.w) });
        show(h('h2', {}, title), h('p', {}, 'Te vagy a jegyző. A többiek az asztalon látják, amit beállítasz.'), weights(d.w, () => { saveDraft(key, d); b.disabled = !isValidWeights(d.w); }, role), b);
        sheet(meeting ? 'Adatok' : 'Adatok és javaslatom', mineCard);
      };
      const why = () => textStep(key, d, { title: 'Miért ez a javaslat?', question: 'Fogalmazzátok meg közösen. Az alapítók ezt fogják olvasni.', back: edit, send: b => submit(key, { w: d.w, text: d.text.trim() }, b), label: 'Beküldöm a csoport nevében' });
      const talk = () => { stage.deal(d.w); show(h('h2', {}, title), h('p', {}, meeting ? TEXT.meetingShort : TEXT.groupShort), h('p', {}, 'Te vagy a jegyző: a végén te viszed be, amiben megállapodtatok.'), go('Beviszem a döntést', () => { setStep(key, 1); edit(); })); sheet(meeting ? 'Adatok' : 'Adatok és javaslatom', mineCard); };
      if (getStep(key) || weightSum(d.w) !== (meeting ? 100 : 0)) edit(); else talk();
      return null;
    }
    const live = h('p', { class: 'note', role: 'status' }), bar = h('div');
    const update = () => {
      const w = view.draft?.[key]?.w; const has = Array.isArray(w) && weightSum(w) > 0;
      stage.deal(has ? w : meeting ? (view.D2?.w || [25, 25, 25, 25]) : [0, 0, 0, 0]);
      live.textContent = has ? `${g.scribeName} most ezt állítja be:` : `A közös döntést ${g.scribeName || 'a jegyző'} viszi be. Itt élőben látjátok majd.`;
      bar.replaceChildren(...(has ? [weightBar(w)] : []));
    };
    show(h('h2', {}, title), h('p', {}, meeting ? TEXT.meetingShort : TEXT.groupShort), live, legendShort(), bar);
    update(); sheet(meeting ? 'Adatok' : 'Adatok és javaslatom', mineCard);
    return { update };
  }

  // Saját eredmény három lépésben: a két asztal, a becslés és a valóság, végül a saját szavak.
  function summary(done, doneLabel) {
    const s = view.summary, n = s.n, own = w => (w && s.role ? moneyM(w, n)['ABCDEF'.indexOf(s.role)] : null);
    const two = h('div', { class: 'two2' }); const ca = h('canvas'), cb = h('canvas');
    two.append(h('figure', {}, ca, h('figcaption', {}, 'Tanácsadóként')), h('figure', {}, cb, h('figcaption', {}, 'Alapítóként')));
    const close = () => two.remove();
    stage.el.querySelector('.two2')?.remove(); stage.el.append(two); stage.plate('read');
    const as = Math.max(0, 'ABCDEF'.indexOf(s.role));
    stage.snap(ca, 'open', s.D1).then(() => stage.snap(cb, 'read', s.D3, { as, ghostW: s.D1 }));
    const row = (t, w) => w ? h('div', {}, h('p', {}, t), weightBar(w)) : null;
    const df = own(s.D3) != null && own(s.D2) != null ? own(s.D3) - own(s.D2) : null;
    const s1 = () => show(h('h2', {}, 'Ugyanaz az asztal'), h('p', {}, 'Az adatok végig ugyanazok maradtak. A fehér körvonal mutatja, hol állt a pénz tanácsadóként.'), legendShort(),
      row('Te, tanácsadóként', s.D1), row('A csoport javaslata', s.D2), row(`Te, ${s.role || ''} alapítóként`, s.D3), row('A taggyűlés döntése', s.D4), go('Tovább a becslésemhez', s2));
    const s2 = () => show(h('h2', {}, 'Becslés és valóság'),
      h('div', { class: 'pair' }, h('div', {}, 'Magadra ennyit tippeltél', h('b', {}, s.estSelf ?? '–')), h('div', {}, 'Ennyi pontot tettél át', h('b', {}, fmtNum(s.shift13, 0)))),
      s.estOthers != null ? h('p', {}, `A csoporttársaidra ${s.estOthers} pontot tippeltél.` + (s.othersAvg != null ? ` Az ő valódi átlaguk ${fmtNum(s.othersAvg, 0)} pont.` : '')) : null,
      df == null ? null : h('p', {}, Math.abs(df) < .05 ? `Alapítóként ugyanannyit hagytál ${s.role} alapítónál, mint a csoport javaslata.` : `Alapítóként ${fmtShort(Math.abs(df))} millió forinttal ${df > 0 ? 'több' : 'kevesebb'} jutott ${s.role} alapítónak, mint a csoport javaslatában.`),
      go('Mit írtam akkor?', s3));
    const s3 = () => show(h('h2', {}, 'A saját szavaid'), h('blockquote', {}, h('b', {}, 'Tanácsadóként'), view.mine.D1?.text || '–'), h('blockquote', {}, h('b', {}, `${s.role || ''} alapítóként`), view.mine.D3?.text || '–'), h('p', {}, TEXT.question), go(doneLabel, () => { close(); done(); }));
    s1();
    return null;
  }
}
