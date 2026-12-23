"""The brief shown before a drill, with the tempo of its first pass, and "I know this": it skips at once, from the brief,
the lesson card and the path."""
import _env
from playwright.sync_api import sync_playwright
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for name, vp, touch in [('desktop', {'width': 1280, 'height': 800}, False), ('phone', {'width': 390, 'height': 844}, True)]:
        ctx = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch)
        ctx.add_init_script("window.__ctPassBars = 4; window.__ctNoDemo = true")
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        vis = lambda sel: pg.locator(sel).first.is_visible()
        playing = lambda: pg.evaluate("document.getElementById('play').classList.contains('on')")
        saved = lambda: pg.evaluate("(() => { const c = JSON.parse(localStorage.getItem('changes-trainer-v1')).course; return Object.keys(c.done).map(k => k + ':' + (c.done[k].known ? 'known' : c.done[k].stars + '*')).join(' ') + ' | points ' + c.pts + ' | now ' + c.cur; })()")
        base = lambda: pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).course.base")
        brief = lambda: (pg.inner_text('#b-head') + ' / ' + pg.inner_text('#b-where')) if vis('#brief') else 'no brief'
        pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
        pg.click('.door[data-place="new"]'); pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(400)
        pg.locator('button[data-act="start"]:visible').first.click(); pg.wait_for_timeout(500)
        print(name, 'start          :', brief(), '| playing', playing(), '| buttons', pg.locator('#brief button:visible').all_inner_texts())
        for li in pg.locator('#b-list li:visible').all_inner_texts(): print(name, '                 ', li.replace('\n', ': '))
        print(name, '                  tempo:', pg.inner_text('.b-tempo').replace('\n', ' '), '|', pg.inner_text('#b-tnote') if vis('#b-tnote') else '')
        fits = pg.evaluate("""(() => { const t = document.getElementById('transport').getBoundingClientRect();
          return ['b-start', 'b-skip', 'b-down', 'b-up'].every((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top >= 0 && r.bottom <= (t.height ? t.top + 1 : innerHeight) && r.height >= 40 && r.width >= 40; }); })()""")
        if not fits: errors.append(name + ': brief buttons off screen or small')
        print(name, '                  Start, skip, minus and plus on screen and 40 px:', fits, '| sideways', pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"))
        pg.click('#b-up'); pg.click('#b-up'); pg.click('#b-up'); pg.wait_for_timeout(100)
        print(name, 'plus 3 times   :', pg.inner_text('#b-bpm'), 'bpm | saved base', base(), '| transport', pg.input_value('#tempo-num'))
        pg.click('#b-down'); pg.wait_for_timeout(100)
        print(name, 'minus once     :', pg.inner_text('#b-bpm'), 'bpm | quarter-note base', base()['quarter'])
        pg.click('#b-start'); pg.wait_for_timeout(1200)
        print(name, 'brief Start    :', brief(), '| playing', playing(), '| tempo', pg.input_value('#tempo-num'), '| lesson-card skip shown', vis('#cs-prove'), '|', pg.inner_text('#cs-status'))
        # skip from the lesson card while it plays
        pg.click('#cs-prove'); pg.wait_for_timeout(600)
        print(name, 'card skip      :', brief(), '| playing', playing(), '|', saved())
        # skip from the brief
        pg.click('#b-skip'); pg.wait_for_timeout(600)
        print(name, 'brief skip     :', brief(), '| playing', playing(), '|', saved())
        # the brief has the only Start: the transport is away until the pass plays. Space still starts it.
        bar = pg.is_visible('#transport')
        pg.keyboard.press('Space'); pg.wait_for_timeout(1000)
        print(name, 'Space starts   :', brief(), '| playing', playing(), '| transport under the brief', bar, '| while playing', pg.is_visible('#transport'), '|', pg.inner_text('#cs-status'))
        if bar or not pg.is_visible('#transport') or playing() != True: errors.append(name + ': transport or Space wrong on the brief')
        pg.click('#stop'); pg.wait_for_timeout(300)
        # back to the path from the lesson card: the lesson goes, the path comes back
        pg.click('#cs-leave'); pg.wait_for_timeout(300)
        print(name, 'back to path   : path', vis('#path'), '| lesson', vis('#course-strip'), '| transport', vis('#transport'))
        if not vis('#path') or vis('#course-strip') or vis('#transport'): errors.append(name + ': leaving a lesson did not show the path alone')
        # skip from the path: pick the unit's third step there and use its button
        pg.locator('.node[data-step]').nth(2).scroll_into_view_if_needed(); pg.locator('.node[data-step]').nth(2).click(); pg.wait_for_timeout(300)
        pg.locator('button[data-act="prove"]:visible').first.click(); pg.wait_for_timeout(600)
        print(name, 'path skip      :', brief(), '|', saved())
        print(name, 'path marks     :', pg.locator('.node.known').count(), 'known nodes |', pg.locator('.node.known .node-k').first.inner_text() if pg.locator('.node.known').count() else '')
        # the brief's own way back, then a known step that is then played: its first pass counts, and a star replaces the mark
        pg.click('#b-back'); pg.wait_for_timeout(300)
        print(name, 'back from brief:', brief(), '| path', vis('#path'))
        pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(300)  # the first unit again: all three of its steps are known by now
        print(name, 'path marks     :', pg.locator('.node.known').count(), 'known nodes in the first unit')
        pg.locator('.node[data-step]').nth(1).click(); pg.wait_for_timeout(300)
        print(name, 'known step     : skip offered again', pg.locator('button[data-act="prove"]:visible').count(), '|', pg.inner_text('.detail .d-best'))
        pg.locator('button[data-act="start"]:visible').first.click(); pg.wait_for_timeout(400)
        print(name, '  its brief    :', brief(), '| skip in brief', vis('#b-skip'))
        for _ in range(60):
            if pg.is_disabled('#b-up'): break
            pg.click('#b-up')
        pg.click('#b-start')
        pg.wait_for_selector('#ask:not([hidden])', timeout=30000); pg.wait_for_timeout(400)
        print(name, '  after pass   :', pg.inner_text('#a-head'), '|', saved().split(' | ')[0])
        pg.screenshot(path=f'/tmp/shots/brief-ask-{name}.png')
        pg.click('[data-ans="easy"]'); pg.wait_for_timeout(300); pg.click('#a-main'); pg.wait_for_timeout(600)
        print(name, 'Easy, next     :', brief(), '| playing', playing(), '| first pass at', pg.inner_text('#b-bpm'))
        pg.reload(); pg.wait_for_timeout(600)
        print(name, 'after reload   :', saved(), '| known nodes', pg.locator('.node.known').count(), '| base', base())
        # Course in the top bar goes back to the path too
        pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(300)
        print(name, 'Course tab     : path', vis('#path'), "| today's set offered", vis('#set-go'))
        # today's set: the brief starts the drill by itself, unless the player touches the tempo
        pg.click('#set-go'); pg.wait_for_timeout(700)
        print(name, 'set, step 1    :', brief(), '|', pg.inner_text('#b-count') if vis('#b-count') else '', '| playing', playing())
        pg.wait_for_timeout(4600); print(name, '  4.6 s later  :', brief(), '| playing', playing())
        pg.click('#cs-setstop'); pg.wait_for_timeout(300)
        pg.click('#set-go'); pg.wait_for_timeout(700); pg.click('#b-down'); pg.wait_for_timeout(4800)
        print(name, 'set, minus     :', brief(), '| countdown shown', vis('#b-count'), '| playing', playing(), '(waits for Start)')
        ctx.close()
    b.close()
print('ERRORS:', errors)
