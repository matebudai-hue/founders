# Teljes végigjátszás: tréner + kivetítő + próbarésztvevők + egy telefon, aki egyben jegyző.
# Futtatás: node local.mjs & python3 test/e2e.py [próbarésztvevők száma] [demo|local]
import os
import re,sys,time
from playwright.sync_api import sync_playwright
BOTS=int(sys.argv[1]) if len(sys.argv)>1 else 9
MODE=sys.argv[2] if len(sys.argv)>2 else 'demo'
B='http://localhost:8090/?'+('demo' if MODE=='demo' else 'tr')
J='http://localhost:8090/?'+('demo&' if MODE=='demo' else '')
D=f'/tmp/e2e{BOTS}{MODE}/';os.makedirs(D,exist_ok=True)
errs=[]
def w(p,n):
    p.on('pageerror',lambda e:errs.append(f'{n}: {e}'));p.on('console',lambda m:errs.append(f'{n}: {m.text}') if m.type=='error' else None);p.on('dialog',lambda d:(errs.append(n+' NATIV ABLAK'),d.accept()))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=b.new_context(viewport={'width':1360,'height':900});t=c.new_page();w(t,'T');t.goto(B);t.wait_for_timeout(800);t.screenshot(path=D+'d0.png')
    t.fill('#cim','Vezetőképzés, 2. nap');t.click('button.primary.big');t.wait_for_url(re.compile('t='));code=t.url.split('t=')[1];t.wait_for_timeout(800)
    t.click('[data-f=menu]');t.click('dialog >> text=Próbarésztvevők hozzáadása');t.fill('dialog input[type=number]',str(BOTS));t.click('dialog >> text=Hozzáadom');t.wait_for_timeout(2500)
    c2=c if MODE=='demo' else b.new_context();ph=c2.new_page();ph.set_viewport_size({'width':390,'height':844});w(ph,'P');ph.goto(J+'j='+code);ph.fill('#nev','Máté');ph.click('text=Belépek');ph.wait_for_selector('text=Szia, Máté',timeout=20000)
    pr=c.new_page();pr.set_viewport_size({'width':1280,'height':720});w(pr,'K');pr.goto(J+'p='+code);pr.wait_for_timeout(2500);pr.screenshot(path=D+'k_K1.png')
    t.bring_to_front();t.wait_for_timeout(500);t.screenshot(path=D+'d1.png')
    t.click('[data-f=next]');t.wait_for_timeout(1500);t.click('.person:has-text("Máté")');t.check('dialog input[type=checkbox]');t.click('dialog >> button.primary');t.wait_for_timeout(500);ph.bring_to_front();ph.wait_for_timeout(3000);ph.screenshot(path=D+'p0.png')
    n=[1]
    def s(x):ph.wait_for_timeout(1600);ph.screenshot(path=D+f'p{n[0]}_{x}.png');n[0]+=1
    def nxt(force=True):
        t.bring_to_front();t.wait_for_timeout(300);t.click('[data-f=next]');t.wait_for_timeout(500)
        if t.locator('dialog[open]').count():
            print('  figyelmeztetés:',t.locator('dialog[open]').inner_text().replace('\n',' | ')[:200]);t.click('dialog >> button.primary')
        ph.bring_to_front();ph.wait_for_timeout(1200)
    def skip():
        if ph.locator('.skip:not(.hide)').count():ph.evaluate("document.querySelector('.skip').click()")
        ph.wait_for_timeout(700)
    def setw(ws):
        for i in range(4):ph.evaluate("([i,v])=>{const e=document.querySelector(`.sl input[data-k='${i}']`);e.value=v;e.dispatchEvent(new Event('input'))}",[i,0])
        for i,v in enumerate(ws):ph.evaluate("([i,v])=>{const e=document.querySelector(`.sl input[data-k='${i}']`);e.value=v;e.dispatchEvent(new Event('input'))}",[i,v])
    go=lambda:ph.click('.go')
    nxt();skip();s('brief');go();s('adat');go();s('nulla');setw([20,25,35,20]);s('oszt');go();ph.fill('textarea','A munka tartotta életben a céget.');go();s('kesz')
    t.bring_to_front();t.wait_for_timeout(5000);t.screenshot(path=D+'d2.png',full_page=True)
    nxt();s('csop')
    scribe=ph.locator('text=Te vagy a jegyző').count();assert scribe==1
    if scribe:go();setw([25,30,25,20]);go();ph.fill('textarea','Közös indok');go()
    else:ph.wait_for_timeout(1500);s('tukor')
    t.bring_to_front();t.wait_for_timeout(7000)
    nxt();skip();s('boritek');go();ph.wait_for_timeout(1500);s('szerep');go();s('dontes');setw([10,60,10,20]);s('dontes2');go();ph.fill('textarea','Én dolgoztam a legtöbbet.');go()
    t.bring_to_front();t.wait_for_timeout(5500);nxt();ph.fill('textarea','Mondhatják, hogy a saját munkámat emelem ki.');s('gyenge');go()
    t.bring_to_front();t.wait_for_timeout(5500);nxt();s('taggy')
    if scribe:go();setw([20,45,20,15]);go()
    t.bring_to_front();t.wait_for_timeout(7000);nxt();s('becs')
    ph.evaluate("()=>document.querySelectorAll('.sl input').forEach((e,i)=>{e.value=i?10:30;e.dispatchEvent(new Event('input'))})");go()
    t.bring_to_front();t.wait_for_timeout(5500);nxt();s('kivet')
    t.bring_to_front();t.wait_for_timeout(1000);t.screenshot(path=D+'d3.png',full_page=True)
    # a kivezetés végig a nagy gombbal: minden kattintás a következő jelenet
    for k in ['KT1','KT2','K51','K52','K3','K4','K7','sajat']:
        t.bring_to_front();t.wait_for_timeout(700);t.screenshot(path=D+f'd_{k}.png');pr.bring_to_front();pr.wait_for_timeout(4000 if k[:2]=='KT' else 900);pr.screenshot(path=D+f'k_{k}.png')
        if k!='sajat':t.bring_to_front();t.click('[data-f=next]')
    ph.bring_to_front();ph.wait_for_timeout(3500);s('o1');go();s('o2');go();s('o3');go()
    nxt();ph.fill('textarea','Év végi bónuszok');ph.click('.opt >> nth=0');s('atv');go();s('atv2')
    t.bring_to_front();t.wait_for_timeout(5000);t.click('[data-f=next]');pr.bring_to_front();pr.wait_for_timeout(900);pr.screenshot(path=D+'k_K9.png')
    # soron kívüli kép, majd vissza a forgatókönyvhöz
    t.bring_to_front();t.click('[data-f=other]');t.wait_for_timeout(300);t.screenshot(path=D+'d_mas.png');t.click('dialog >> text=Gyenge pontok');t.wait_for_timeout(600);pr.bring_to_front();pr.wait_for_timeout(700);assert 'gyenge pontjai' in pr.inner_text('h1')
    t.bring_to_front();t.click('[data-f=tsubs]');t.wait_for_timeout(400);t.screenshot(path=D+'d_valaszok.png',full_page=True)
    # visszanyitás: a telefon a korábbi válaszból indul, és újra beküldhető
    t.bring_to_front();t.click('tr:has(th:has-text("Máté")) .cell >> nth=0');t.wait_for_timeout(300);t.screenshot(path=D+'d_valasz.png');t.click('dialog >> text=Visszaadom javításra');t.wait_for_timeout(1200)
    ph.bring_to_front();ph.wait_for_selector('text=Mi alapján osszák el?');s('vissza')
    assert ph.evaluate("[...document.querySelectorAll('.sl output')].map(e=>+e.textContent)")==[20,25,35,20]
    setw([25,25,25,25]);go();ph.fill('textarea','Javított válasz');go();ph.wait_for_selector('text=Ezt viszed magaddal')
    t.bring_to_front();t.wait_for_selector('.cell:has-text("Javított válasz")')
    t.click('[data-f=torun]');nxt();s('vege');ph.reload();ph.wait_for_selector('text=Köszönjük, Máté');b.close()
print('HIBÁK',len(errs));[print(' ',e[:300]) for e in errs[:12]]
sys.exit(1 if errs else 0)
