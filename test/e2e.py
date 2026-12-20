# Teljes végigjátszás helyi szerverrel: 1 tréner + kivetítő + 9 résztvevő (5 + 4 fős csoport).
# Futtatás: node local.mjs & python3 test/e2e.py
import re, sys, time
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8090/'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 9
SHOTS = '/tmp/shots/'
errors = []

def watch(page, who):
    page.on('dialog', lambda d: d.accept())
    page.on('pageerror', lambda e: errors.append(f'{who}: {e}'))
    page.on('console', lambda m: errors.append(f'{who}: {m.text}') if m.type == 'error' else None)

def wait_text(page, text, timeout=15000):
    page.get_by_text(text, exact=False).first.wait_for(timeout=timeout)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    tctx = br.new_context(viewport={'width': 1300, 'height': 900})
    tr = tctx.new_page(); watch(tr, 'tréner')
    tr.goto(BASE + '?tr')
    tr.get_by_placeholder('Pl. Telekom').fill('Próbajáték')
    tr.get_by_role('button', name='Új foglalkozás indítása').click()
    tr.wait_for_url(re.compile(r'\?t='))
    code = tr.url.split('?t=')[1]
    print('kód:', code)
    proj = tctx.new_page(); watch(proj, 'kivetítő')
    proj.goto(BASE + '?p=' + code)
    wait_text(proj, 'Lépj be a telefonodon')

    ps = []
    for i in range(N):
        c = br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        pg = c.new_page(); watch(pg, f'r{i}')
        pg.goto(BASE + '?j=' + code)
        pg.get_by_placeholder('Becenév').fill(f'Játékos{i}')
        pg.get_by_role('button', name='Belépek').click()
        wait_text(pg, 'Mindjárt kezdünk')
        ps.append(pg)
    wait_text(proj, f'{N} fő csatlakozott')
    proj.screenshot(path=SHOTS + 'k1.png')

    def next_phase(label):
        tr.get_by_role('button', name=re.compile('^Következő: ' + label)).click()
        tr.wait_for_timeout(500)

    tr.get_by_role('button', name='Automatikus csoportbontás').click()
    tr.wait_for_timeout(600)
    next_phase('Tanácsadói egyéni')

    def fill_weights(pg, w):
        nums = pg.locator('.weights input[type=number]')
        for k in range(4):
            nums.nth(k).fill(str(w[k]))

    for i, pg in enumerate(ps):
        wait_text(pg, 'Tanácsadói feladat')
        fill_weights(pg, [40, 20, 20, 20] if i % 2 else [10, 30, 30, 30])
        pg.get_by_placeholder('Indoklás').fill(f'Tanácsadói indoklás {i}')
        if i == 0: pg.screenshot(path=SHOTS + 'p_d1.png', full_page=True)
        pg.get_by_role('button', name='Beküldés').click()
    for pg in ps: wait_text(pg, 'Beküldve ✓')

    next_phase('Tanácsadói közös')
    # jegyző keresése
    scribes = []
    for pg in ps:
        wait_text(pg, 'közös')
        if pg.get_by_text('Te vagy a csoport jegyzője').count(): scribes.append(pg)
    assert len(scribes) == 2, f'jegyzők: {len(scribes)}'
    for k, sp in enumerate(scribes):
        fill_weights(sp, [30, 30, 20, 20])
        sp.get_by_placeholder('A csoport közös indoklása').fill(f'Közös indoklás {k}')
    time.sleep(2)
    others = [pg for pg in ps if pg not in scribes]
    wait_text(others[0], '30 / 30 / 20 / 20')  # élő tükör
    others[0].screenshot(path=SHOTS + 'p_mirror.png', full_page=True)
    for sp in scribes: sp.get_by_role('button', name='Beküldés a csoport nevében').click()
    for pg in ps: wait_text(pg, 'A csoport közös javaslata')

    next_phase('Szereposztás')
    for i, pg in enumerate(ps):
        wait_text(pg, 'alapító.')
        if i == 0: pg.screenshot(path=SHOTS + 'p_d3.png', full_page=True)
        fill_weights(pg, [0, 60, 30, 10] if i % 3 else [50, 10, 20, 20])
        pg.get_by_placeholder('Indoklás').fill(f'Alapítói indoklás {i}')
        pg.get_by_role('button', name='Beküldés').click()
    for pg in ps: wait_text(pg, 'Beküldve ✓')

    next_phase('Saját gyengeség')
    for i, pg in enumerate(ps):
        wait_text(pg, 'Mielőtt tárgyaltok')
        pg.locator('textarea').nth(0).fill(f'Gyenge pont {i}')
        pg.get_by_role('button', name='Beküldés').click()
    for pg in ps: wait_text(pg, 'Beküldve ✓')

    next_phase('Taggyűlés')
    for sp in scribes:
        wait_text(sp, 'Taggyűlés')
        fill_weights(sp, [20, 40, 20, 20])
        sp.get_by_role('button', name='Beküldés a csoport nevében').click()
    for pg in ps: wait_text(pg, 'A taggyűlés döntése megszületett')

    next_phase('Vakfolt')
    for i, pg in enumerate(ps):
        wait_text(pg, 'Becslés')
        inp = pg.locator('input[type=number]')
        inp.nth(0).fill('30'); inp.nth(1).fill(str(5 + i))
        pg.get_by_role('button', name='Beküldés').click()
    for pg in ps: wait_text(pg, 'Beküldve ✓')

    next_phase('Kivezetés')
    wait_text(ps[0], 'A saját összegzésed')
    ps[0].screenshot(path=SHOTS + 'p_summary.png', full_page=True)

    for view in ['Állapot', 'Négy döntés', 'Indoklások', 'Vakfolt', 'Csoportok', 'A két eszköz', 'Gyenge pontok']:
        tr.locator('.tabs').get_by_role('button', name=view).click()
        tr.wait_for_timeout(900)
        if view == 'Négy döntés':
            tr.get_by_role('button', name='Alapítói döntések felfedése').click(); tr.wait_for_timeout(900)
        proj.screenshot(path=SHOTS + 'proj_' + view.replace(' ', '_') + '.png', full_page=True)

    next_phase('Átvitel')
    for i, pg in enumerate(ps):
        wait_text(pg, 'Mit viszel magaddal')
        pg.locator('textarea').nth(0).fill('Év végi bónusz')
        pg.locator('input[type=radio]').nth(i % 3).check()
        pg.get_by_role('button', name='Beküldés').click()
    for pg in ps: wait_text(pg, 'Köszönöm')
    tr.locator('.tabs').get_by_role('button', name='Átvitel').click(); tr.wait_for_timeout(900)
    proj.screenshot(path=SHOTS + 'proj_atvitel.png', full_page=True)

    # visszanyitás próbája
    tr.locator('section:has(h2:has-text("Beküldések"))').get_by_role('button', name='Megnyitás').click()
    tr.wait_for_timeout(400)
    tr.get_by_role('button', name='Visszanyit').nth(2).click()  # az első tag D1-e
    tr.wait_for_timeout(1500)
    reopened = [pg for pg in ps if pg.get_by_text('Tanácsadói feladat').count()]
    assert len(reopened) == 1, f'visszanyitott: {len(reopened)}'
    pg = reopened[0]
    fill_weights(pg, [25, 25, 25, 25]); pg.get_by_placeholder('Indoklás').fill('Javított')
    pg.get_by_role('button', name='Beküldés').click()
    wait_text(pg, 'Köszönöm')
    wait_text(tr, '25 / 25 / 25 / 25 — Javított')
    next_phase('Lezárva')
    wait_text(ps[1], 'Köszönöm, hogy játszottál')
    tr.screenshot(path=SHOTS + 'trainer.png', full_page=True)
    br.close()

bad = [e for e in errors if 'favicon' not in e]
print('HIBÁK:', len(bad)); [print(' ', e) for e in bad[:20]]
print('KÉSZ')
