"""The brief shown before a drill, and "I know this": it skips at once, from the brief, the lesson card and the path."""
import _env
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    for name, vp, touch in [('desktop', {'width':1280,'height':800}, False), ('phone', {'width':390,'height':844}, True)]:
        ctx = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch)
        ctx.add_init_script("window.__ctRampSecs = 14")
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
        vis = lambda sel: pg.locator(sel).first.is_visible()
        playing = lambda: pg.evaluate("document.getElementById('play').classList.contains('on')")
        saved = lambda: pg.evaluate("(() => { const c = JSON.parse(localStorage.getItem('changes-trainer-v1')).course; return Object.keys(c.done).map(k => k + ':' + (c.done[k].known ? 'known' : c.done[k].stars + '*')).join(' ') + ' | points ' + c.pts + ' | now ' + c.cur; })()")
        brief = lambda: (pg.inner_text('#b-head') + ' / ' + pg.inner_text('#b-where')) if vis('#brief') else 'no brief'
        pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
        pg.click('.door[data-place="new"]'); pg.wait_for_timeout(400)
        pg.locator('button[data-act="start"]:visible').first.click(); pg.wait_for_timeout(500)
        print(name, 'start          :', brief(), '| playing', playing(), '| buttons', pg.locator('#brief button:visible').all_inner_texts())
        for li in pg.locator('#b-list li').all_inner_texts(): print(name, '                 ', li.replace('\n', ': '))
        print(name, '                  tip:', pg.inner_text('#b-tip'), '| fits:', pg.evaluate("(() => { const r = document.getElementById('b-start').getBoundingClientRect(), k = document.getElementById('b-skip').getBoundingClientRect(), t = document.getElementById('transport').getBoundingClientRect(); return r.top >= 0 && k.bottom <= t.top + 1 && r.height >= 40 && k.height >= 40; })()"),
              '| sideways', pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"))
        pg.screenshot(path=f'/tmp/shots/brief-{name}.png')
        pg.click('#b-start'); pg.wait_for_timeout(1200)
        print(name, 'brief Start    :', brief(), '| playing', playing(), '| tempo', pg.input_value('#tempo-num'), '| lesson-card skip shown', vis('#cs-prove'), pg.inner_text('#cs-prove') if vis('#cs-prove') else '')
        # skip from the lesson card while it plays
        pg.click('#cs-prove'); pg.wait_for_timeout(600)
        print(name, 'card skip      :', brief(), '| playing', playing(), '|', saved())
        # skip from the brief
        pg.click('#b-skip'); pg.wait_for_timeout(600)
        print(name, 'brief skip     :', brief(), '| playing', playing(), '|', saved())
        # Play on the transport starts the drill from the brief
        pg.click('#play'); pg.wait_for_timeout(1000)
        print(name, 'transport Play :', brief(), '| playing', playing())
        pg.click('#stop'); pg.wait_for_timeout(300)
        # skip from the path: pick step 6 there and use its button
        pg.locator('.node[data-step]').nth(5).scroll_into_view_if_needed(); pg.locator('.node[data-step]').nth(5).click(); pg.wait_for_timeout(300)
        pg.locator('button[data-act="prove"]:visible').first.click(); pg.wait_for_timeout(600)
        print(name, 'path skip      :', brief(), '|', saved())
        print(name, 'path marks     :', pg.locator('.node.known').count(), 'known nodes |', pg.locator('.node.known .node-k').first.inner_text() if pg.locator('.node.known').count() else '')
        # a known step that is then played earns its star and loses the mark
        pg.locator('.node[data-step]').nth(1).click(); pg.wait_for_timeout(300)
        print(name, 'known step     : skip offered again', pg.locator('button[data-act="prove"]:visible').count())
        pg.locator('button[data-act="start"]:visible').first.click(); pg.wait_for_timeout(400)
        print(name, '  its brief    :', brief(), '| skip in brief', vis('#b-skip'))
        pg.click('#b-start')
        pg.wait_for_selector('#result:not([hidden])', timeout=45000); pg.wait_for_timeout(600)
        print(name, '  after minute :', pg.inner_text('#r-head'), '|', saved().split(' | ')[0])
        pg.click('#r-next'); pg.wait_for_timeout(600)
        print(name, 'result Next    :', brief(), '| playing', playing())
        pg.reload(); pg.wait_for_timeout(600)
        print(name, 'after reload   :', saved(), '| known nodes', pg.locator('.node.known').count())
        # today's set: the brief starts the drill by itself
        pg.click('#set-go'); pg.wait_for_timeout(700)
        print(name, 'set, step 1    :', brief(), '|', pg.inner_text('#b-count') if vis('#b-count') else '', '| playing', playing())
        pg.wait_for_timeout(5600); print(name, '  5 s later    :', brief(), '| playing', playing())
        ctx.close()
    b.close()
print('ERRORS:', errors)
