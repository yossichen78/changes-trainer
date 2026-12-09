import _env
from _env import show, pick, check, fill, click, close
from playwright.sync_api import sync_playwright
URL=_env.URL
errors=[]
def page(b, sim=None, w=1180):
    pg = b.new_context(viewport={'width':w,'height':1100}).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.add_init_script('window.__ctTestMode = true;')  # test mode is hidden for now; this brings it back
    if sim is not None: pg.add_init_script('window.__ctSim = ' + sim + ';')
    pg.goto(URL); pg.wait_for_timeout(500)
    return pg
def run(pg, secs, tempo='140', bars=(0,1)):
    check(pg, '#countin', False); fill(pg, '#tempo-num', tempo)
    pg.locator('.bar').nth(bars[0]).click(); pg.locator('.bar').nth(bars[1]).click()
    check(pg, '#test-on'); pg.wait_for_timeout(300); fill(pg, '#mic-latency','0')
    pg.click('#play'); pg.wait_for_timeout(int(secs*1000)); pg.click('#stop'); pg.wait_for_timeout(200)
    return ' | '.join([pg.inner_text('#score-pct'), pg.inner_text('#score-detail'), pg.inner_text('#score-history'),
        'tab ok/off/bad %d/%d/%d' % (pg.locator('.n.ok').count(), pg.locator('.n.off').count(), pg.locator('.n.bad').count()), 'sum: '+pg.inner_text('#test-sum')])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = page(b, '{offset: 0}');              print('scripted perfect player :', run(pg, 8.2))
    pg.screenshot(path='shot-test.png')
    pg = page(b, '{offset: 0, wrongEvery: 4}');print('every 4th note wrong    :', run(pg, 8.2))
    close(pg); pg.screenshot(path='shot-test-tab.png')
    pg = page(b, '{offset: 0, skipEvery: 3}'); print('every 3rd note skipped  :', run(pg, 8.2))
    pg = page(b, '{offset: 0.05}');            print('50 ms late throughout   :', run(pg, 8.2))
    pg = page(b, '{offset: 0, lateEvery: 2, lateBy: 0.12}'); print('every 2nd 120 ms late   :', run(pg, 8.2))
    pg = page(b, '{offset: 0}');               print('16ths, connected, @110  :', (pick(pg, 'subdiv', 'sixteenth'), pick(pg, 'mode', 'connect'), run(pg, 9.2, tempo='110'))[2])
    # calibration: scripted player answers each click 60 ms late
    pg = page(b, '{calOffset: 0.06}'); check(pg, '#test-on'); pg.wait_for_timeout(300); pg.click('#mic-cal'); pg.wait_for_timeout(10200)
    print('calibration (60 ms late):', pg.input_value('#mic-latency'), 'ms |', pg.inner_text('#test-msg'))
    check(pg, '#test-on', False); print('test off                :', pg.inner_text('#test-sum'), '| score hidden', not pg.is_visible('#score'), '| Sound flag off', 'flag' not in pg.get_attribute('#open-sound', 'class'))
    b.close()
    # the real microphone path, with Chrome's fake capture device
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture=' + _env.WAV])
    pg = page(b); check(pg, '#test-on'); notes=set()
    for _ in range(40):
        pg.wait_for_timeout(110); notes.add(pg.inner_text('#mic-note'))
    print('fake microphone         :', pg.inner_text('#test-sum'), '| heard', sorted(notes), '| level', pg.evaluate("document.getElementById('mic-level').style.width"))
    b.close()
    # microphone refused
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--deny-permission-prompts'])
    pg = page(b); show(pg, '#test-on'); pg.click('#test-on', force=True); pg.wait_for_timeout(1500)  # click, not check: the page unticks it at once when the microphone is refused
    print('microphone refused      :', 'checked' if pg.is_checked('#test-on') else 'unchecked', '|', pg.inner_text('#test-msg')[:70], '| play still works:', (pg.click('#play'), pg.wait_for_timeout(600), pg.inner_text('#play-label'))[2])
    b.close()
print('ERRORS:', errors)
