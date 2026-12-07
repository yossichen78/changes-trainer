import _env
from _env import pick, check, fill, close
from playwright.sync_api import sync_playwright
URL=_env.URL
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_context(viewport={'width':1180,'height':1300}).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    frets = lambda a, z: pg.evaluate("([a,z]) => [...document.querySelectorAll('#tab .n')].filter(g => +g.dataset.b >= a && +g.dataset.b <= z).map(g => g.textContent).join(' ')", [a, z])
    st = lambda: ' | '.join([pg.inner_text('#play-label'), pg.inner_text('#now-label'), pg.inner_text('#now-chord').replace('\n',''), 'cur bar ' + str(pg.evaluate("[...document.querySelectorAll('.bar')].findIndex(c => c.classList.contains('cur')) + 1")), 'ring ' + ('on' if float(pg.evaluate("document.querySelector('.fb-cur').getAttribute('cx')")) > 0 else 'off')])
    check(pg, '#countin', False); close(pg); pg.check('#tab-full'); fill(pg, '#tempo-num','200')
    pick(pg, 'mode', 'connect')
    print('at rest            :', st(), '| stop disabled', pg.is_disabled('#stop'))
    # --- pause keeps the bar, the chord, the note and the line
    pg.click('#play'); pg.wait_for_timeout(7000)            # ~5.8 bars at 200
    pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    paused = st(); line1 = frets(0, 31); print('paused             :', paused)
    pg.wait_for_timeout(700); print('still there        :', st() == paused, '| line unchanged', frets(0,31) == line1)
    # --- arrows move bar by bar while paused, with the shape for each bar
    pg.keyboard.press('ArrowLeft'); a1 = st(); pg.keyboard.press('ArrowLeft'); a2 = st(); pg.click('#next-bar'); a3 = st()
    print('left               :', a1); print('left again         :', a2); print('forward (button)   :', a3, '| line unchanged', frets(0,31) == line1)
    # --- loop the hard bars while paused: their notes stay as they were
    b58 = frets(4, 7)
    pg.locator('.bar').nth(4).click(); pg.locator('.bar').nth(7).click()
    print('loop set (paused)  :', pg.inner_text('#loop-info'), '| notes on bars 5-8 kept', frets(4,7) == b58, '|', st())
    # --- mode 2: same notes again
    pick(pg, 'repeat', 'same'); close(pg); pg.click('#play'); pg.wait_for_timeout(5600)   # 4 bars = 4.8 s -> into the 2nd time round
    lab = pg.inner_text('#now-label'); pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    print('same notes again   :', lab, '| bars 5-8 identical', frets(4,7) == b58)
    # --- mode 1: the line carries on
    pick(pg, 'repeat', 'continue'); close(pg); pg.click('#play'); pg.wait_for_timeout(5600)
    lab = pg.inner_text('#now-label'); pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    now58 = frets(4,7); print('the line carries on:', lab, '| bars 5-8 changed', now58 != b58)
    print('   was:', b58[:44]); print('   now:', now58[:44])
    # --- back while playing
    pg.click('#play'); pg.wait_for_timeout(2600); before = pg.inner_text('#now-label'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(350); after = pg.inner_text('#now-label')
    pg.keyboard.press('ArrowLeft'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(350); after2 = pg.inner_text('#now-label')
    print('back while playing :', before.split(',')[0], '->', after.split(',')[0], '->', after2.split(',')[0], '| still playing', pg.inner_text('#play-label') == 'Pause')
    # --- stop goes home; count-in on resume
    pg.keyboard.press('Escape'); print('stop (Esc)         :', st())
    check(pg, '#countin'); close(pg); pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight'); print('cursor to bar 7    :', st())
    pg.click('#play'); pg.wait_for_timeout(500); c = pg.inner_text('#now-label'); pg.wait_for_timeout(1300); print('play from there    :', c, '->', pg.inner_text('#now-label'))
    pg.click('#stop'); pg.click('#loop-clear')
    # --- whole form, restart mode: repeat control is off, lines identical
    pick(pg, 'mode', 'restart'); print('repeat disabled in restart mode:', pg.is_disabled('button[data-val="same"]'))
    # the transport's own tempo buttons and the keys
    t0 = int(pg.input_value('#tempo-num')); pg.click('#tempo-up'); pg.click('#tempo-up'); t1 = int(pg.input_value('#tempo-num')); pg.click('#tempo-down'); t2 = int(pg.input_value('#tempo-num'))
    pg.keyboard.press('ArrowUp'); t3 = int(pg.input_value('#tempo-num')); pg.keyboard.press(']'); pos = pg.inner_text('#pos-out')
    print('tempo buttons/keys :', t0, '->', t1, '->', t2, '-> up arrow', t3, '| ] ->', pos)
    # Esc closes an open popover first, and only the next Esc stops
    pg.click('#play'); pg.wait_for_timeout(600); pg.click('.chip[data-chip="subdiv"]'); pg.keyboard.press('Escape')
    print('Esc with a popover :', 'popover closed' if pg.is_hidden('#pop-subdiv') else 'popover open', '| still', pg.inner_text('#play-label')); pg.keyboard.press('Escape'); print('second Esc         :', pg.inner_text('#play-label'))
    pg.screenshot(path='shot-transport.png', clip={'x':0,'y':740,'width':1180,'height':160})
    b.close()
print('ERRORS:', errors)
