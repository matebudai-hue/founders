// Forgatókönyv: minden lépéshez egy vagy több jelenet tartozik. A dashboard egyetlen nagy gombja ezeken vezet végig.
// Jelenet: v = kivetített kép, step = felfedés foka, btn = a gomb felirata, amivel ide jutsz, now = mi történik, watch = mire figyelj, ask = kérdés a csoporthoz.
import { PHASES, phaseIndex } from './texts.js';

export const CUES = {
  F0: { title: 'Csoportok', task: 'Keressétek meg a csoporttársaitokat, és üljetek egy asztalhoz.', pic: 'closed',
    now: 'A résztvevők a kivetített QR-kóddal lépnek be.', watch: 'Ne áruld el, hogy később szerepet kapnak.', scenes: [{ v: 'K1' }] },
  F1: { title: 'Tanácsadóként, egyedül', task: 'Oszd el a pénzt a telefonodon, és írd le, miért így döntöttél.', pic: 'open',
    now: 'Mindenki egyedül osztja el a 100 pontot, és leírja, miért.', watch: 'Csendben dolgozzanak, ne beszéljenek össze.', scenes: [{ v: 'K2' }] },
  F2: { title: 'Tanácsadóként, közösen', task: 'Tegyétek le a telefont. Állapodjatok meg egy közös javaslatban.', pic: 'open',
    now: 'A csoportok megbeszélik, ki mit javasolt. A közös döntést a jegyző viszi be.', watch: 'Jegyezz fel egy-két elvet, amire hivatkoznak. A kivezetésnél jól jön.', scenes: [{ v: 'K2' }] },
  F3: { title: 'Alapítóként, egyedül', task: 'Nyisd ki a borítékodat, és hozd meg a döntésed. Még ne beszéljétek meg.', pic: 'read',
    now: 'Mindenki megtudja, melyik alapító lett, és egyedül újra dönt.', watch: 'Legyen csend, és ne kommentáld a szerepeket.', scenes: [{ v: 'K2' }] },
  F4: { title: 'Mielőtt tárgyaltok', task: 'Írd le a javaslatod két leggyengébb pontját.', pic: 'read',
    now: 'Mindenki leírja a saját javaslata két leggyengébb pontját.', watch: 'Ez lesz az egyik eszköz, amit magukkal visznek. Még ne nevezd meg.', scenes: [{ v: 'K2' }] },
  F5: { title: 'Taggyűlés', task: 'Tegyétek le a telefont. Hozzatok közös, végleges döntést.', pic: 'meet',
    now: 'Az alapítók tárgyalnak. A végső döntést a jegyző viszi be.', watch: 'Figyeld, mennyire esik egybe az érvük a saját érdekükkel.', scenes: [{ v: 'K2' }] },
  F6: { title: 'Becslés', task: 'Tippeld meg, mennyit változtattak a többiek, és mennyit te.', pic: 'top',
    now: 'Mindenki megtippeli, mennyit változtattak a többiek, és mennyit ő maga.', watch: 'Az eredményekről még ne beszélj.', scenes: [{ v: 'K2' }] },
  F7: { title: 'Nézzük meg együtt', task: 'Tegyétek le a telefont.', pic: 'meet', scenes: [
    { v: 'KT', name: 'A tanácsadói asztal', now: 'A csoport közös tanácsadói javaslata látszik.', ask: 'Miért ezt tartottátok igazságosnak?' },
    { v: 'KT', step: 2, name: 'Az alapítói asztal', now: 'Mellette megjelent, hogyan döntöttek alapítóként. A fehér körvonal mutatja, hol állt korábban a pénz.', ask: 'Az adatok ugyanazok maradtak. Mi változott?' },
    { v: 'K5', name: 'A tippek', now: 'Az látszik, mennyit tippeltek a többiekre, és mennyit magukra.', ask: 'Miért tippeltetek így?' },
    { v: 'K5', step: 2, name: 'A valóság', now: 'Megjelent, valójában hány pontot tettek át.', ask: 'Mit gondolsz a tippedről most?' },
    { v: 'K3', step: 2, name: 'Minden döntés', now: 'Mindenki két döntése látszik, a szerepével együtt.', ask: 'Mikor változott meg a véleményed arról, mi igazságos?' },
    { v: 'K4', name: 'Az indoklások', now: 'Az látszik, ki mit írt tanácsadóként és alapítóként.', ask: 'Ki olvasná fel a két indoklását?', watch: 'Csak önkéntest kérj.' },
    { v: 'K7', name: 'A két eszköz', now: 'Itt nevezd meg a két eszközt, amit végig használtak: a szabály előre rögzítését és a saját gyenge pont leírását.', ask: 'Melyik segített volna a legutóbbi nehéz döntésednél?' },
    { v: 'K2', summary: true, name: 'Saját eredmény', now: 'Mindenki a saját eredményét nézi a telefonján.', ask: 'Mit vettél észre magadon?' },
  ] },
  F8: { title: 'Mit viszel magaddal?', task: 'Válassz egy saját helyzetet és egy eszközt.', pic: 'door', scenes: [
    { v: 'K2', name: 'Saját helyzet', now: 'Mindenki választ egy saját helyzetet és egy eszközt, amit kipróbál.', watch: 'Kérj konkrétumot: mikor lesz, és mit kell elosztani?' },
    { v: 'K9', name: 'Mit viszünk magunkkal', now: 'A vállalások láthatók a kivetítőn.', ask: 'Ki mesél a sajátjáról?' },
  ] },
  F9: { title: 'Köszönjük a játékot!', task: '', pic: 'door', now: 'Vége a gyakorlatnak. A saját eredményét mindenki megnézheti még a telefonján.', scenes: [{ v: 'K2' }] },
};
export const VIEWS = { K1: 'Belépési QR-kód', K2: 'Feladat és állapot', KT: 'Két asztal', K5: 'Tippek és valóság', K3: 'Minden döntés', K6: 'A csoportok döntései', K4: 'Indoklások', K8: 'Gyenge pontok', K7: 'A két eszköz', K9: 'Mit visznek magukkal', K0: 'Fekete kép' };

export const sceneIndex = s => Math.min(Math.max(0, s.scene || 0), CUES[s.phase].scenes.length - 1);
export const sceneOf = s => ({ ...CUES[s.phase], ...CUES[s.phase].scenes[sceneIndex(s)] });

// Merre visz a nagy gomb, illetve a Vissza?
export function nextMove(s) {
  if (s.phase === 'F0' && !s.groups.length) return { kind: 'groups' };
  const i = sceneIndex(s) + 1, sc = CUES[s.phase].scenes[i];
  if (sc) return { kind: 'scene', i, label: sc.name };
  const p = PHASES[phaseIndex(s.phase) + 1];
  return p ? { kind: 'phase', id: p.id, label: p.short } : { kind: 'export' };
}
export function prevMove(s) {
  const i = sceneIndex(s); if (i > 0) return { kind: 'scene', i: i - 1 };
  const p = PHASES[phaseIndex(s.phase) - 1]; return p ? { kind: 'phase', id: p.id } : null;
}
// A kivetítő és a telefonok beállítása egy jelenethez.
export function enterScene(s, i) {
  const sc = CUES[s.phase].scenes[i], pi = phaseIndex(s.phase);
  return { ...s, scene: i, showSummary: sc.summary || pi > 7 ? true : s.phase === 'F7' ? false : s.showSummary,
    projector: { ...s.projector, view: sc.v, step: sc.step || 1, pid: null, gid: null } };
}
