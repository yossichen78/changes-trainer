import _env
from playwright.sync_api import sync_playwright
URL=_env.URL
errors=[]
def page(b, sim=None, w=1180):
    pg = b.new_context(viewport={'width':w,'height':1100}).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    if sim is not None: pg.add_init_script('window.__ctSim = ' + sim + ';')
    pg.goto(URL); pg.wait_for_timeout(400); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    return pg
def run(pg, secs, tempo='140', bars=(0,1)):
    pg.uncheck('#countin'); pg.fill('#tempo-num', tempo); pg.dispatch_event('#tempo-num','change')
    pg.locator('.bar').nth(bars[0]).click(); pg.locator('.bar').nth(bars[1]).click()
    pg.check('#test-on'); pg.wait_for_timeout(300); pg.fill('#mic-latency','0'); pg.dispatch_event('#mic-latency','change')
    pg.click('#play'); pg.wait_for_timeout(int(secs*1000)); pg.click('#stop'); pg.wait_for_timeout(200)
    return ' | '.join([pg.inner_text('#score-pct'), pg.inner_text('#score-detail'), pg.inner_text('#score-history'),
        'tab ok/off/bad %d/%d/%d' % (pg.locator('.n.ok').count(), pg.locator('.n.off').count(), pg.locator('.n.bad').count()), 'sum: '+pg.inner_text('#test-sum')])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = page(b, '{offset: 0}');              print('scripted perfect player :', run(pg, 8.2))
    pg.screenshot(path='shot-test.png', clip={'x':0,'y':150,'width':1180,'height':230})
    pg = page(b, '{offset: 0, wrongEvery: 4}');print('every 4th note wrong    :', run(pg, 8.2))
    pg.locator('#tab').scroll_into_view_if_needed(); pg.screenshot(path='shot-test-tab.png', clip={'x':0,'y':pg.evaluate("document.getElementById('score').getBoundingClientRect().top + scrollY - 60") - pg.evaluate('scrollY'),'width':1180,'height':330})
    pg = page(b, '{offset: 0, skipEvery: 3}'); print('every 3rd note skipped  :', run(pg, 8.2))
    pg = page(b, '{offset: 0.05}');            print('50 ms late throughout   :', run(pg, 8.2))
    pg = page(b, '{offset: 0, lateEvery: 2, lateBy: 0.12}'); print('every 2nd 120 ms late   :', run(pg, 8.2))
    pg = page(b, '{offset: 0}');               print('16ths, connected, @110  :', (pg.click('button[data-val="sixteenth"]'), pg.click('button[data-val="connect"]'), run(pg, 9.2, tempo='110'))[2])
    # calibration: scripted player answers each click 60 ms late
    pg = page(b, '{calOffset: 0.06}'); pg.check('#test-on'); pg.wait_for_timeout(300); pg.click('#mic-cal'); pg.wait_for_timeout(10200)
    print('calibration (60 ms late):', pg.input_value('#mic-latency'), 'ms |', pg.inner_text('#test-msg'))
    pg.uncheck('#test-on'); print('test off                :', pg.inner_text('#test-sum'), '| score hidden', not pg.is_visible('#score'))
    b.close()
    # the real microphone path, with Chrome's fake capture device
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture=' + _env.WAV])
    pg = page(b); pg.check('#test-on'); notes=set()
    for _ in range(40):
        pg.wait_for_timeout(110); notes.add(pg.inner_text('#mic-note'))
    print('fake microphone         :', pg.inner_text('#test-sum'), '| heard', sorted(notes), '| level', pg.evaluate("document.getElementById('mic-level').style.width"))
    b.close()
    # microphone refused
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--deny-permission-prompts'])
    pg = page(b); pg.check('#test-on', force=True); pg.wait_for_timeout(1500)
    print('microphone refused      :', 'checked' if pg.is_checked('#test-on') else 'unchecked', '|', pg.inner_text('#test-msg')[:70], '| play still works:', (pg.click('#play'), pg.wait_for_timeout(600), pg.inner_text('#play-label'))[2])
    b.close()
print('ERRORS:', errors)
