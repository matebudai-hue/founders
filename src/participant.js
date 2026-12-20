// Résztvevői felület (telefon).
import { h, paras, founderTable, shareTable, weightEditor, toast, wText, signedM } from './ui.js';
import { TEXT } from './texts.js';
import { isValidWeights, fmtM, fmtNum, CRITERIA, weightSum, makeId, shares as sharesCalc } from './engine.js';

export async function startParticipant(store, root, code) {
  code = (code || '').toUpperCase().trim();
  await store.init();
  const pidKey = 'founders.pid.' + code;
  let pid = code ? localStorage.getItem(pidKey) : null;

  if (!code || !pid) return joinScreen();

  let view = null, me = null, screenKey = null, screen = null;
  const drafts = {};
  const timers = {};

  store.watchView(code, pid, v => { view = v; render(); }, err);
  store.watchPlayer(code, pid, p => {
    if (p === null) { localStorage.removeItem(pidKey); location.reload(); return; }
    me = p; render();
  }, err);
  setInterval(() => store.updatePlayer(code, pid, {}).catch(() => {}), 60_000);

  function err(e) { console.error(e); }

  function joinScreen() {
    const codeIn = h('input', { value: code, placeholder: 'Pl. K7M2QP', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off' });
    const nameIn = h('input', { placeholder: 'Becenév', maxlength: 20, autocomplete: 'nickname' });
    const msg = h('p', { class: 'error' });
    const btn = h('button', { class: 'primary', onclick: join }, 'Belépek');
    root.replaceChildren(h('main', { class: 'narrow' },
      h('h1', {}, 'Alapítók'),
      h('label', {}, 'Foglalkozáskód', codeIn),
      h('label', {}, 'Becenév (ezt látja a tréner és a csoportod)', nameIn),
      btn, msg));
    (code ? nameIn : codeIn).focus();
    async function join() {
      const c = codeIn.value.toUpperCase().trim();
      const n = nameIn.value.trim();
      if (c.length !== 6) { msg.textContent = 'A foglalkozáskód 6 karakter.'; return; }
      if (!n) { msg.textContent = 'Adj meg egy becenevet.'; return; }
      btn.disabled = true; msg.textContent = '';
      const id = makeId();
      try {
        await store.joinPlayer(c, id, n);
        localStorage.setItem('founders.pid.' + c, id);
        const u = new URL(location.href); u.searchParams.set('j', c);
        location.replace(u.toString());
      } catch (e) {
        console.error(e);
        msg.textContent = 'Nem sikerült belépni. Ellenőrizd a kódot, vagy kérdezd meg a trénert.';
        btn.disabled = false;
      }
    }
  }

  // ----- piszkozat mentése és beküldés -----
  function saveDraft(key, value) {
    drafts[key] = value;
    try { localStorage.setItem(`founders.draft.${code}.${key}`, JSON.stringify(value)); } catch { /* tele */ }
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => {
      const n = me?.sub?.[key]?.n || 0;
      store.updatePlayer(code, pid, { ['sub.' + key]: { ...value, n, submitted: false } }).catch(err);
    }, key === 'G2' || key === 'G4' ? 350 : 900);
  }
  function draftOf(key, fallback) {
    if (drafts[key]) return drafts[key];
    const s = me?.sub?.[key];
    if (s && !s.submitted) return (drafts[key] = strip(s));
    try { const l = JSON.parse(localStorage.getItem(`founders.draft.${code}.${key}`)); if (l) return (drafts[key] = l); } catch { /* nincs */ }
    return (drafts[key] = fallback);
  }
  const strip = s => { const { n, submitted, ...rest } = s; return rest; };
  async function submit(key, value) {
    clearTimeout(timers[key]);
    const n = Math.max(me?.sub?.[key]?.n || 0, view?.reopenN?.[key] || 0) + 1;
    await store.updatePlayer(code, pid, { ['sub.' + key]: { ...value, n, submitted: true } });
    delete drafts[key];
    localStorage.removeItem(`founders.draft.${code}.${key}`);
  }
  function status(key) {
    if (view?.accepted?.[key]) return 'accepted';
    const s = me?.sub?.[key];
    if (s?.submitted && (s.n || 0) > (view?.reopenN?.[key] || 0)) return 'pending';
    return 'open';
  }

  // ----- képernyőválasztás -----
  function currentScreen() {
    if (!view || !me) return { id: 'loading' };
    if (view.removed) return { id: 'removed' };
    if (!view.inGroup) return { id: 'nogroup' };
    const reo = (view.reopened || []).find(k => status(k) !== 'accepted');
    if (reo) return { id: reo };
    const map = { F0: 'wait0', F1: 'D1', F2: 'G2', F3: 'D3', F4: 'weak', F5: 'G4', F6: 'est', F7: 'debrief', F8: 'transfer', F9: 'end' };
    return { id: map[view.phase] || 'wait0' };
  }

  function render() {
    const sc = currentScreen();
    const key = JSON.stringify([sc.id, status(sc.id), view?.group?.isScribe, view?.role, view?.group?.name, view?.group?.n,
      view?.showSummary, !!view?.D2, view?.phase]);
    if (key === screenKey && screen?.update) { screen.update(); return; }
    if (key === screenKey) return;
    screenKey = key;
    screen = build(sc.id);
    root.replaceChildren(h('main', { class: 'narrow participant' },
      h('div', { class: 'topline' }, h('span', {}, me?.name || ''), view?.group ? h('span', {}, view.group.name) : null),
      screen.el));
    window.scrollTo(0, 0);
  }

  function waiting(title, text) { return { el: h('section', { class: 'center' }, h('h2', {}, title), text ? h('p', {}, text) : null, h('div', { class: 'spinner' })) }; }
  function submitted(text) { return { el: h('section', { class: 'center' }, h('h2', {}, 'Beküldve ✓'), h('p', {}, text || 'Várj a következő lépésre.')) }; }
  const pendingEl = () => waiting('Beküldve', 'Pillanat, a tréner gépe rögzíti…');

  function build(id) {
    const g = view?.group;
    switch (id) {
      case 'loading': return waiting('Kapcsolódás…');
      case 'removed': return { el: h('section', { class: 'center' }, h('h2', {}, 'Kikerültél a foglalkozásból'), h('p', {}, 'Ha tévedés, szólj a trénernek.')) };
      case 'nogroup': return waiting('Mindjárt kezdünk', 'A tréner hamarosan csoportokba oszt.');
      case 'wait0': return waiting('Mindjárt kezdünk', g ? `A csoportod: ${g.name}.` : null);
      case 'D1': case 'D3': return decisionScreen(id);
      case 'G2': case 'G4': return groupScreen(id);
      case 'weak': return weakScreen();
      case 'est': return estScreen();
      case 'debrief': return debriefScreen();
      case 'transfer': return transferScreen();
      case 'end': return endScreen();
      default: return waiting('Várj a következő lépésre');
    }
  }

  function decisionScreen(key) {
    const st = status(key);
    if (st === 'pending') return pendingEl();
    if (st === 'accepted') return submitted(key === 'D1' ? 'A javaslatodat rögzítettük. Várj a következő lépésre.' : 'A döntésedet rögzítettük. Várj a következő lépésre.');
    const g = view.group;
    const founder = key === 'D3';
    const base = founder ? (view.D2?.w || [25, 25, 25, 25]) : [25, 25, 25, 25];
    const d = draftOf(key, { w: base.slice(), text: '' });
    const shareBox = h('div');
    const paintShares = () => shareBox.replaceChildren(shareTable(d.w, g.n, g.letters, founder ? view.role : null, founder ? view.D2?.w : null));
    const ed = weightEditor({ value: d.w, onChange: w => { d.w = w; saveDraft(key, d); paintShares(); btn.disabled = !ready(); } });
    const ta = h('textarea', { rows: 5, maxlength: 1000, placeholder: 'Indoklás', value: d.text, oninput: () => { d.text = ta.value; saveDraft(key, d); btn.disabled = !ready(); } });
    const ready = () => isValidWeights(d.w) && d.text.trim().length > 0;
    const btn = h('button', { class: 'primary', disabled: !ready(), onclick: async () => {
      const msg = founder ? 'Beküldöd az alapítói döntésedet? Beküldés után nem módosítható.' : 'Beküldöd a javaslatodat? Beküldés után nem módosítható.';
      if (!confirm(msg)) return;
      btn.disabled = true;
      try { await submit(key, { w: d.w, text: d.text.trim() }); } catch (e) { err(e); toast('Nem sikerült beküldeni. Próbáld újra.'); btn.disabled = false; }
    } }, 'Beküldés');
    paintShares();
    const accept = founder && view.D2 ? h('button', { class: 'secondary', onclick: async () => {
      if (!d.text.trim()) { toast('Előbb írd meg az indoklást.'); ta.focus(); return; }
      if (!confirm('Elfogadod a tanácsadói javaslatot változtatás nélkül? Beküldés után nem módosítható.')) return;
      await submit(key, { w: view.D2.w.slice(), text: d.text.trim() });
    } }, 'Elfogadom a javaslatot') : null;
    const intro = founder
      ? [h('div', { class: 'card role' }, h('div', { class: 'big' }, view.role ? `Te vagy ${view.role} alapító.` : 'Nincs alapítói szereped.'),
          view.role && view.D2 ? h('p', {}, 'A tanácsadói javaslat szerint neked járna: ', h('b', {}, fmtM(shareOf(view.D2.w)))) : null,
          !view.D2 ? h('p', { class: 'muted' }, 'A csoport közös tanácsadói javaslata nem érkezett meg, ezért egyenlő súlyozásból indulsz.') : null),
        ...paras(TEXT.founder),
        view.D2 ? h('div', { class: 'card' }, h('h3', {}, 'A tanácsadók javaslata'), h('p', {}, wText(view.D2.w) + ' pont'), h('p', { class: 'quote' }, view.D2.text)) : null]
      : [h('h2', {}, 'Tanácsadói feladat'), ...paras(TEXT.consultant)];
    return { el: h('section', {}, ...intro,
      h('h3', {}, 'Az alapítók adatai'), founderTable(g.letters, founder ? view.role : null),
      h('p', {}, 'Felosztható nyereség: ', h('b', {}, fmtM(g.profit))),
      h('h3', {}, founder ? 'A te döntésed' : 'A te javaslatod'), h('p', { class: 'muted' }, TEXT.mechanism),
      ed, shareBox, h('label', {}, 'Indoklás', ta), h('div', { class: 'actions' }, btn, accept)) };
  }
  function shareOf(w) { return w && view.group && view.role ? sharesCalc(w, view.group.n)[view.role] : null; }

  function groupScreen(key) {
    const g = view.group;
    const st = status(key);
    const meeting = key === 'G4';
    const title = meeting ? 'Taggyűlés' : 'Tanácsadói feladat – közös javaslat';
    const intro = meeting ? [h('p', {}, TEXT.meeting)] : [h('p', {}, TEXT.consultantGroup)];
    const remind = meeting
      ? (view.mine.weak ? h('div', { class: 'card' }, h('h3', {}, 'A javaslatod gyenge pontjai'), h('p', {}, '1. ' + view.mine.weak.a), view.mine.weak.b ? h('p', {}, '2. ' + view.mine.weak.b) : null) : null)
      : (view.mine.D1 ? h('div', { class: 'card' }, h('h3', {}, 'A te egyéni javaslatod'), h('p', {}, wText(view.mine.D1.w) + ' pont'), h('p', { class: 'quote' }, view.mine.D1.text)) : null);
    const roleLine = meeting && view.role ? h('p', {}, `Te vagy ${view.role} alapító.`) : null;
    if (st === 'accepted') {
      const fin = meeting ? view.D4 : view.D2;
      return { el: h('section', {}, h('h2', {}, title), h('p', {}, meeting ? 'A taggyűlés döntése megszületett.' : 'A csoport közös javaslata:'),
        fin ? h('div', { class: 'card' }, h('p', {}, wText(fin.w) + ' pont'), !meeting && fin.text ? h('p', { class: 'quote' }, fin.text) : null,
          shareTable(fin.w, g.n, g.letters, meeting ? view.role : null)) : null,
        h('p', { class: 'muted' }, 'Várj a következő lépésre.')) };
    }
    if (g.isScribe) {
      if (st === 'pending') return pendingEl();
      const base = meeting ? (view.D2?.w || [25, 25, 25, 25]) : [25, 25, 25, 25];
      const d = draftOf(key, { w: base.slice(), text: '' });
      const shareBox = h('div');
      const paint = () => shareBox.replaceChildren(shareTable(d.w, g.n, g.letters, meeting ? view.role : null));
      const ready = () => isValidWeights(d.w) && (meeting || d.text.trim().length > 0);
      const ed = weightEditor({ value: d.w, onChange: w => { d.w = w; saveDraft(key, d); paint(); btn.disabled = !ready(); } });
      const ta = meeting ? null : h('textarea', { rows: 5, maxlength: 1000, placeholder: 'A csoport közös indoklása', value: d.text, oninput: () => { d.text = ta.value; saveDraft(key, d); btn.disabled = !ready(); } });
      const btn = h('button', { class: 'primary', disabled: !ready(), onclick: async () => {
        if (!confirm(meeting ? 'Beküldöd a taggyűlés végleges döntését?' : 'Beküldöd a csoport közös javaslatát?')) return;
        btn.disabled = true;
        try { await submit(key, meeting ? { w: d.w } : { w: d.w, text: d.text.trim() }); } catch (e) { err(e); toast('Nem sikerült beküldeni.'); btn.disabled = false; }
      } }, 'Beküldés a csoport nevében');
      paint();
      return { el: h('section', {}, h('h2', {}, title), ...intro, roleLine,
        h('div', { class: 'card scribe' }, 'Te vagy a csoport jegyzője: te viszed be a közös döntést. A többiek élőben látják, amit beállítasz.'),
        remind, h('h3', {}, 'Az alapítók adatai'), founderTable(g.letters, meeting ? view.role : null),
        h('p', {}, 'Felosztható nyereség: ', h('b', {}, fmtM(g.profit))),
        meeting && view.D2 ? h('p', { class: 'muted' }, 'Kiindulás: a tanácsadói javaslat (' + wText(view.D2.w) + ').') : null,
        ed, shareBox, ta ? h('label', {}, 'Közös indoklás', ta) : null, h('div', { class: 'actions' }, btn)) };
    }
    // nem jegyző: élő tükör
    const mirror = h('div', { class: 'card mirror' });
    const paintMirror = () => {
      const dr = view.draft?.[key];
      const w = dr?.w && weightSum(dr.w) === 100 ? dr.w : null;
      mirror.replaceChildren(h('h3', {}, 'A jegyző beállítása most'),
        dr?.w ? h('p', {}, wText(dr.w) + ' pont' + (w ? '' : ' (még nem 100)')) : h('p', { class: 'muted' }, 'A jegyző még nem kezdte el.'),
        w ? shareTable(w, g.n, g.letters, meeting ? view.role : null) : null,
        !meeting && dr?.text ? h('p', { class: 'quote' }, dr.text) : null);
    };
    paintMirror();
    return {
      el: h('section', {}, h('h2', {}, title), ...intro, roleLine,
        h('p', {}, `A közös döntést ${g.scribeName || 'a jegyző'} viszi be.`), remind, mirror,
        h('h3', {}, 'Az alapítók adatai'), founderTable(g.letters, meeting ? view.role : null)),
      update: paintMirror,
    };
  }

  function weakScreen() {
    const st = status('weak');
    if (st === 'pending') return pendingEl();
    if (st === 'accepted') return submitted();
    const d = draftOf('weak', { a: '', b: '' });
    const a = h('textarea', { rows: 3, maxlength: 500, value: d.a, oninput: () => { d.a = a.value; saveDraft('weak', d); btn.disabled = !d.a.trim(); } });
    const b = h('textarea', { rows: 3, maxlength: 500, value: d.b, oninput: () => { d.b = b.value; saveDraft('weak', d); } });
    const btn = h('button', { class: 'primary', disabled: !d.a.trim(), onclick: async () => {
      btn.disabled = true;
      try { await submit('weak', { a: d.a.trim(), b: d.b.trim() }); } catch (e) { err(e); toast('Nem sikerült beküldeni.'); btn.disabled = false; }
    } }, 'Beküldés');
    return { el: h('section', {}, h('h2', {}, 'Mielőtt tárgyaltok'), view.role ? h('p', {}, `Te vagy ${view.role} alapító.`) : null,
      h('p', {}, TEXT.weak),
      view.mine.D3 ? h('div', { class: 'card' }, h('h3', {}, 'Az alapítói döntésed'), h('p', {}, wText(view.mine.D3.w) + ' pont'), h('p', { class: 'quote' }, view.mine.D3.text)) : null,
      h('label', {}, '1. gyenge pont', a), h('label', {}, '2. gyenge pont', b), h('div', { class: 'actions' }, btn)) };
  }

  function estScreen() {
    const st = status('est');
    if (st === 'pending') return pendingEl();
    if (st === 'accepted') return submitted();
    const d = draftOf('est', { others: '', self: '' });
    const mk = (k) => h('input', { type: 'number', min: 0, max: 100, step: 1, inputmode: 'numeric', value: d[k], oninput: e => { d[k] = e.target.value; saveDraft('est', d); btn.disabled = !ok(); } });
    const iv = v => { const x = Number(v); return v !== '' && Number.isInteger(x) && x >= 0 && x <= 100; };
    const ok = () => iv(d.others) && iv(d.self);
    const o = mk('others'), s = mk('self');
    const btn = h('button', { class: 'primary', disabled: !ok(), onclick: async () => {
      btn.disabled = true;
      try { await submit('est', { others: Number(d.others), self: Number(d.self) }); } catch (e) { err(e); toast('Nem sikerült beküldeni.'); btn.disabled = false; }
    } }, 'Beküldés');
    return { el: h('section', {}, h('h2', {}, 'Becslés'), ...paras(TEXT.estimate),
      h('label', {}, 'A csoportod többi tagja átlagosan ennyi pontot tett át:', o),
      h('label', {}, 'Én ennyi pontot tettem át:', s), h('div', { class: 'actions' }, btn)) };
  }

  function summaryEl() {
    const s = view.summary;
    if (!s) return null;
    const row = (label, w, share) => h('tr', {}, h('td', {}, label), h('td', {}, wText(w)), h('td', {}, share != null ? fmtM(share) : '–'));
    return h('div', { class: 'card' }, h('h3', {}, 'A saját összegzésed'),
      s.role ? h('p', {}, `${s.role} alapító voltál.`) : null,
      h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, 'Döntés'), h('th', {}, CRITERIA.map(c => c.label.split(' ').pop()).join(' / ')), h('th', {}, 'A szereped része'))),
        h('tbody', {}, row('Egyéni tanácsadói', s.D1, s.shareD1), row('Közös tanácsadói', s.D2, s.shareD2), row('Egyéni alapítói', s.D3, s.shareD3), row('Közös alapítói', s.D4, s.shareD4))),
      s.shareD1 != null && s.shareD3 != null ? h('p', {}, 'Saját részed változása a két egyéni döntés között: ', h('b', {}, signedM(s.shareD3 - s.shareD1))) : null,
      h('p', {}, 'Ennyi pontot tettél át valójában: ', h('b', {}, fmtNum(s.shift13, 0))),
      s.estSelf != null ? h('p', {}, 'Ennyit tippeltél magadra: ', h('b', {}, s.estSelf), ', a többiekre: ', h('b', {}, s.estOthers)) : null);
  }

  function debriefScreen() {
    return { el: h('section', {}, h('h2', {}, 'Nézzük együtt a kivetítőn'), summaryEl()) };
  }
  function transferScreen() {
    const st = status('transfer');
    if (st === 'pending') return pendingEl();
    if (st === 'accepted') return { el: h('section', {}, h('h2', {}, 'Köszönöm ✓'), summaryEl()) };
    const d = draftOf('transfer', { situation: '', tool: null, text: '' });
    const sit = h('textarea', { rows: 3, maxlength: 500, value: d.situation, oninput: () => { d.situation = sit.value; saveDraft('transfer', d); btn.disabled = !ok(); } });
    const radios = TEXT.tools.map((t, i) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'tool', checked: d.tool === i, onchange: () => { d.tool = i; saveDraft('transfer', d); btn.disabled = !ok(); } }), t));
    const txt = h('textarea', { rows: 2, maxlength: 500, value: d.text, placeholder: 'Hogyan? (nem kötelező)', oninput: () => { d.text = txt.value; saveDraft('transfer', d); } });
    const ok = () => d.situation.trim() && d.tool != null;
    const btn = h('button', { class: 'primary', disabled: !ok(), onclick: async () => {
      btn.disabled = true;
      try { await submit('transfer', { situation: d.situation.trim(), tool: d.tool, text: d.text.trim() }); } catch (e) { err(e); toast('Nem sikerült beküldeni.'); btn.disabled = false; }
    } }, 'Beküldés');
    return { el: h('section', {}, h('h2', {}, 'Mit viszel magaddal?'),
      h('label', {}, TEXT.transferSituation, sit), h('p', {}, TEXT.transferTool), ...radios, txt, h('div', { class: 'actions' }, btn)) };
  }
  function endScreen() {
    return { el: h('section', {}, h('h2', {}, 'Köszönöm, hogy játszottál!'), summaryEl()) };
  }
}

