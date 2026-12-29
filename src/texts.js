// Résztvevői szövegek és fázisok. A szövegek a specifikáció 10. fejezetéből.

export const PHASES = [
  { id: 'F0', short: 'Belépés', label: 'Csatlakozás és csoportbontás' },
  { id: 'F1', short: 'Egyéni javaslat', label: 'Egyéni tanácsadói javaslat', key: 'D1' },
  { id: 'F2', short: 'Közös javaslat', label: 'Közös tanácsadói javaslat', key: 'G2', group: true },
  { id: 'F3', short: 'Szerepek', label: 'Szerepek és egyéni alapítói döntés', key: 'D3' },
  { id: 'F4', short: 'Gyenge pontok', label: 'Saját gyenge pontok', key: 'weak' },
  { id: 'F5', short: 'Taggyűlés', label: 'Taggyűlés', key: 'G4', group: true },
  { id: 'F6', short: 'Becslés', label: 'Becslés', key: 'est' },
  { id: 'F7', short: 'Kivezetés', label: 'Kivezetés' },
  { id: 'F8', short: 'Átvitel', label: 'Átvitel', key: 'transfer' },
  { id: 'F9', short: 'Vége', label: 'Lezárva' },
];
export const phaseIndex = id => PHASES.findIndex(p => p.id === id);
export const phaseOf = id => PHASES[phaseIndex(id)];
export const keyPhase = key => PHASES.find(p => p.key === key)?.id;

export const TEXT = {
  consultant: [
    'Hat évvel ezelőtt néhány barát közösen alapított egy vállalkozást. Az első években minden megtermelt nyereséget visszaforgattak a cégbe, amely mára stabilan és eredményesen működik.',
    'Idén először döntöttek úgy, hogy a nyereség egy részét felosztják maguk között. Mivel az alapítók különböző mértékben és különböző módon járultak hozzá a vállalkozás sikeréhez, egy külső tanácsadó céget bíztak meg a nyereségelosztási rendszer kidolgozásával.',
    'Ti vagytok a tanácsadó cég munkatársai. Rendelkezésetekre állnak az alapítók adatai és a felosztható nyereség összege.',
    'A feladatotok egy olyan nyereségelosztási rendszer kidolgozása, amely hosszú távon is szolgálja a vállalkozás érdekeit. Először mindenki egyénileg készíti el a javaslatát, és írásban indokolja.',
  ],
  consultantShort: n => [
    'Hat évvel ezelőtt néhány barát közösen alapított egy céget. Minden nyereséget visszaforgattak, a vállalkozás mára stabil.',
    `Idén először felosztanak maguk között ${{ 4: 'negyvenmillió', 5: 'ötvenmillió', 6: 'hatvanmillió' }[n]} forintot. Az alapítók különböző módon járultak hozzá a sikerhez, ezért titeket, külső tanácsadókat kértek fel a szabály kidolgozására.`,
    'A rendszer hosszú távon is szolgálja a vállalkozás érdekeit. Először mindenki egyedül dolgozik.',
  ],
  mechanismShort: 'Négy szempont között osztasz el 100 pontot, és a pénz ennek megfelelően kerül az alapítókhoz. Az egyenlő rész fejenként ugyanannyi. Egy köteg egymillió forint.',
  groupShort: 'Tegyétek le a telefont, és beszéljétek meg, ki mit javasolt és miért. A végén egy közös javaslat szülessen.',
  meetingShort: 'Tegyétek le a telefont, és tárgyaljatok. A végén egy közös, végleges döntés szülessen a pénzről.',
  founderShort: [
    'A tanácsadó cég elküldte a munkáját. A végső döntést azonban az alapítóknak kell meghozniuk.',
    'Mostantól ti vagytok az alapítók. Előtted egy boríték.',
  ],
  estimateShort: 'Kétszer osztottál el egyedül 100 pontot: tanácsadóként és alapítóként. Szerinted a 100 pontból mennyi került át egyik szempontról a másikra a két döntés között?',
  question: 'Változott a véleményed arról, hogy mi igazságos? Ha igen, mikor: amikor többet tudtál a helyzetről, vagy amikor megtudtad, hogy téged hogyan érint?',
  toolCards: [
    ['Szabály előre', 'Az elvet akkor rögzítjük, amikor még senki nem tudja, kit hogyan érint.'],
    ['A saját gyenge pontom', 'Tárgyalás előtt leírom, mi a leggyengébb az érvelésemben.'],
    ['Mindkettő', ''],
  ],
  mechanism: 'Ossz el 100 pontot a négy szempont között. A rendszer a pontok arányában osztja fel a nyereséget: a tőkére, a munkára és az árbevételre jutó részt az alapítók saját adatainak arányában, az egyenlő részt fejenként egyformán.',
  consultantGroup: 'Beszéljétek meg az egyéni javaslatokat, és fogadjatok el egy közös javaslatot. A csoport írásban indokolja a közös döntést.',
  founder: [
    'A tanácsadó cég elkészítette a javaslatát, amelyet az alapítók megkaptak. A végső döntést azonban nekik kell meghozniuk.',
    'Mostantól ti vagytok a vállalkozás alapítói. Megkaptad a saját szerepedet, és láthatod, mekkora összeg járna neked a tanácsadók javaslata alapján.',
    'A javaslatot elfogadhatod, de módosíthatod is. Döntsd el egyénileg, és írásban indokold.',
  ],
  weak: 'Mielőtt leültök tárgyalni, írd le, mi a javaslatod két leggyengébb pontja. Melyik az az érv, amellyel a többi alapító a leginkább meg tudja támadni?',
  meeting: 'Vitassátok meg a javaslatokat, és hozzátok meg a közös, végleges döntést a nyereség elosztásáról.',
  estimate: [
    'Tanácsadóként és alapítóként is elosztottál 100 pontot a szempontok között. Szerinted a csoportod többi tagja átlagosan hány pontot tett át egyik szempontról a másikra a két döntés között? És te hányat?',
    'Példa: ha valaki tanácsadóként 50 pontot adott a tőkére, alapítóként pedig 30-at, és a 20 pontot a munkára tette át, az 20 pont áthelyezés.',
  ],
  transferSituation: 'Mi a következő helyzet, ahol pénzt, feladatot vagy elismerést kell elosztanod?',
  transferTool: 'Melyik eszközt használod majd?',
  tools: ['Szabály előre rögzítése', 'Saját gyengeség leírása', 'Mindkettő'],
};
