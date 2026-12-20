// Résztvevői szövegek és fázisok. A szövegek a specifikáció 10. fejezetéből.

export const PHASES = [
  { id: 'F0', label: 'Csatlakozás és csoportbontás' },
  { id: 'F1', label: 'Tanácsadói egyéni javaslat', key: 'D1' },
  { id: 'F2', label: 'Tanácsadói közös javaslat', key: 'G2', group: true },
  { id: 'F3', label: 'Szereposztás és egyéni alapítói döntés', key: 'D3' },
  { id: 'F4', label: 'Saját gyengeség', key: 'weak' },
  { id: 'F5', label: 'Taggyűlés', key: 'G4', group: true },
  { id: 'F6', label: 'Vakfolt-becslés', key: 'est' },
  { id: 'F7', label: 'Kivezetés' },
  { id: 'F8', label: 'Átvitel', key: 'transfer' },
  { id: 'F9', label: 'Lezárva' },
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
  transferSituation: 'A következő helyzet, ahol pénzt, feladatot vagy elismerést kell majd elosztanom:',
  transferTool: 'Ebben ezt az eszközt fogom használni:',
  tools: ['Szabály előre rögzítése', 'Saját gyengeség leírása', 'Mindkettő'],
};
