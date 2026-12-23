"""Module demos: a module opens by playing its end result, then offers to start it or skip it. The demo is the app playing:
it earns nothing. Covers the first Start, a full-length demo, the card at five sizes, Start, Hear it again, Skip the demo,
skipping a module (and bringing it back), the buttons on the path, a reload in the middle, and the doors."""
import json
import _env
from playwright.sync_api import sync_playwright
errors = []
SIZES = [('phone', 390, 844, True), ('phone on its side', 844, 390, True), ('tablet', 820, 1180, True), ('tablet on its side', 1180, 820, True), ('desktop', 1440, 900, False)]


def page(b, init='', w=1280, h=800, touch=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch and w < 600)
    ctx.add_init_script(init)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
    return pg


course = lambda pg: pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).course")
card = lambda pg: '%s / %s' % (pg.inner_text('#cs-title'), pg.inner_text('#cs-status'))
playing = lambda pg: pg.evaluate("document.getElementById('play').getAttribute('aria-pressed')") == 'true'
expand = "for (let i = 0; i < 14; i++) { const x = document.querySelector('.chap-h[aria-expanded=false]'); if (!x) break; x.click(); }"


def to_path(pg):
    if not pg.is_visible('#path'): pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(250)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ---------- entering the first triad plays the module demo at its real length
    pg = page(b)
    pg.click('[data-place="new"]'); pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(300)
    print('path          :', [t.replace('\n', ' ') for t in pg.locator('.chap.open .mod-row button').all_inner_texts()], '| modules', pg.locator('.chap').count())
    pg.click('.d-btns [data-act="start"]'); t0 = pg.evaluate('performance.now()')
    seen = []
    for i in range(140):
        if pg.is_visible('#demo'): break
        st = '%s | %s | tab: %s' % (pg.inner_text('#cs-status'), pg.inner_text('#cs-tip'), pg.inner_text('#line-meta'))
        if not seen or seen[-1][1] != st: seen.append((round((pg.evaluate('performance.now()') - t0) / 1000, 1), st, pg.input_value('#tempo-num')))
        pg.wait_for_timeout(400)
    took = round((pg.evaluate('performance.now()') - t0) / 1000, 1)
    for t, st, bpm in seen: print('  demo %5.1f s : %s bpm | %s' % (t, bpm, st))
    c = course(pg)
    print('  ended %5.1f s: card %s | %s | %s | buttons %s' % (took, pg.is_visible('#demo'), pg.inner_text('#dm-where'), pg.inner_text('#dm-head'), pg.locator('#demo button:visible').all_inner_texts()))
    print('  earned      : steps', len(c['done']), '| points', c['pts'], '| seconds today', sum(c['days'].values()) if c['days'] else 0, '| seen', c['seen'])
    if len(seen) < 3 or c['done'] or c['pts'] or c['days'] or not c['seen'].get('m1'): errors.append('demo earned something or did not play its parts')
    if not (25 < took < 45): errors.append('demo length %s s' % took)
    pg.click('#dm-again'); pg.wait_for_timeout(1500)
    print('Hear it again :', card(pg), '| playing', playing(pg), '| lesson buttons', pg.locator('#course-strip button:visible').all_inner_texts())
    pg.click('#cs-demoskip'); pg.wait_for_timeout(300)
    print('Skip the demo : card', pg.is_visible('#demo'), '| playing', playing(pg))
    pg.click('#dm-start'); pg.wait_for_timeout(400)
    print('Start module  : brief', pg.is_visible('#brief'), '|', pg.inner_text('#b-where'), '|', pg.inner_text('#b-head'), '| tempo', pg.inner_text('#b-bpm'), '| saved step', course(pg)['cur'])
    if pg.inner_text('#b-head') != 'Play the triad' or course(pg)['cur'] != 'maj/triad': errors.append('Start did not open the first step')
    # the module has been heard: its next Start goes straight to the brief
    pg.click('#b-back'); pg.wait_for_timeout(300)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(500)
    print('Start again   : brief', pg.is_visible('#brief'), '| demo', pg.is_visible('#demo'), '| playing', playing(pg))
    if not pg.is_visible('#brief') or playing(pg): errors.append('the demo played twice')
    # "I know this" through the last step of the module walks into module 2: its demo plays
    pg.click('#b-back'); pg.wait_for_timeout(200)
    pg.click('.station[data-unit="251"]'); pg.wait_for_timeout(200); pg.locator('.node[data-step="251/scale"]').click(); pg.wait_for_timeout(200)
    pg.click('.d-btns [data-act="prove"]'); pg.wait_for_timeout(1500)
    print('into module 2 :', pg.inner_text('#cs-unit'), '|', card(pg), '| playing', playing(pg))
    if 'Module 2' not in pg.inner_text('#cs-unit') or not playing(pg): errors.append('module 2 did not open with its demo')
    # a reload in the middle of a demo: back on the path, nothing left open
    pg.reload(); pg.wait_for_timeout(600)
    print('reload mid-demo: path', pg.is_visible('#path'), '| lesson', pg.is_visible('#course-strip'), '| saved step', course(pg)['cur'], '| next up', pg.inner_text('.stn.next .st-t').replace('\n', ' '))
    if not pg.is_visible('#path') or course(pg)['cur']: errors.append('a demo was left open after a reload')
    pg.context.close()

    # ---------- skipping modules, with short demos
    pg = page(b, "window.__ctDemoBars = 1")
    pg.click('[data-place="new"]'); pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(300)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_selector('#demo:visible', timeout=40000)
    for want in ['Module 2', 'Module 3']:
        pg.click('#dm-skip'); pg.wait_for_timeout(700)
        print('skip module   : now', pg.inner_text('#cs-unit'), '|', card(pg), '| playing', playing(pg), '| skipped units', sorted(course(pg)['skip'].keys()))
        if want not in pg.inner_text('#cs-unit'): errors.append('skipping did not open ' + want)
        pg.wait_for_selector('#demo:visible', timeout=60000)
    pg.click('#dm-start'); pg.wait_for_timeout(400)
    print('  start m3    :', pg.inner_text('#b-where'), '|', pg.inner_text('#b-head'), '|', [x.replace('\n', ': ')[:44] for x in pg.locator('#b-list li').all_inner_texts()])
    to_path(pg); pg.evaluate(expand); pg.wait_for_timeout(200)
    heads = [t.replace('\n', ' ') for t in pg.locator('.chap-h').all_inner_texts()]
    print('  path        :', heads[:3], '| next up', pg.inner_text('.stn.next .st-t').replace('\n', ' '), '| module 1 link:', pg.locator('[data-act="skipmod"][data-ch="m1"]').inner_text())
    if 'Skipped' not in heads[0] or 'Skipped' not in heads[1] or 'Skipped' in heads[2]: errors.append('skipped modules not marked: %s' % heads[:3])
    # bring one back from the path; skip another from the path
    pg.locator('[data-act="skipmod"][data-ch="m1"]').click(); pg.wait_for_timeout(300); pg.evaluate(expand); pg.wait_for_timeout(200)
    pg.locator('[data-act="skipmod"][data-ch="m5"]').click(); pg.wait_for_timeout(300); pg.evaluate(expand); pg.wait_for_timeout(200)
    heads = [t.replace('\n', ' ') for t in pg.locator('.chap-h').all_inner_texts()]
    print('  on the path : module 1', heads[0], '| module 5', heads[4], '| next up', pg.inner_text('.stn.next .st-t').replace('\n', ' '), '| skipped units', sorted(course(pg)['skip'].keys()))
    if 'Skipped' in heads[0] or 'Skipped' not in heads[4]: errors.append('skip toggles on the path')
    # the demo button on the path; Start after it goes to the module's first step not yet played; starting a skipped module brings it back
    pg.locator('[data-act="demo"][data-ch="m5"]').click(); pg.wait_for_timeout(600)
    print('demo from path:', pg.inner_text('#cs-unit'), '|', card(pg), '|', pg.inner_text('#pos-out'), pg.inner_text('#pos-frets'))
    pg.wait_for_selector('#demo:visible', timeout=60000)
    print('  its card    :', pg.inner_text('#dm-skip'))
    pg.click('#dm-start'); pg.wait_for_timeout(400)
    print('  Start       :', pg.inner_text('#b-where'), '|', pg.inner_text('#b-head'), '| module 5 skipped units left', [k for k in course(pg)['skip'] if k.startswith('pos-251')])
    if any(k.startswith('pos-251') for k in course(pg)['skip']): errors.append('starting a skipped module left it skipped')
    # leaving in the middle of a demo gives the position back
    to_path(pg); pg.evaluate(expand); pg.wait_for_timeout(200)
    pg.locator('[data-act="demo"][data-ch="m6"]').click(); pg.wait_for_timeout(700)
    during = pg.inner_text('#pos-out')
    pg.click('#cs-leave'); pg.wait_for_timeout(300); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(300)
    print('left mid-demo : position during', during, '| after', pg.inner_text('#pos-out'), '| key', pg.evaluate("document.getElementById('key-name').textContent"), '| playing', playing(pg))
    if pg.inner_text('#pos-out') != 'Position V': errors.append('position not given back after a demo')
    pg.context.close()

    # ---------- the doors: "I know my arpeggios" starts at the cadence and keeps its skips; "I play tunes" opens the tunes demo
    pg = page(b, "window.__ctDemoBars = 1")
    pg.click('[data-place="arps"]'); pg.wait_for_timeout(300)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_selector('#demo:visible', timeout=40000)
    pg.click('#dm-start'); pg.wait_for_timeout(400)
    print('door arps     :', pg.inner_text('#b-where'), '|', pg.inner_text('#b-head'), '| skipped units', sorted(course(pg)['skip'].keys()))
    if 'major 2-5-1' not in pg.inner_text('#b-where') or 'maj' not in course(pg)['skip']: errors.append('arps door: wrong start or lost its skips')
    pg.context.close()
    pg = page(b, "window.__ctDemoBars = 2")
    pg.click('[data-place="tunes"]'); pg.wait_for_timeout(300)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(1500)
    print('door tunes    :', pg.inner_text('#cs-unit'), '|', card(pg), '|', pg.inner_text('#cs-tip'), '| tune', pg.inner_text('#tune-name') if pg.locator('#tune-name').count() else '')
    pg.context.close()

    # ---------- today's set plays no demos
    saved = {'course': {'v': 4, 'place': 'new', 'goal': 5, 'done': {'maj/triad': {'n': 1, 'bpm': 90, 'at': 1767225600000, 'stars': 1}}}}
    ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    ctx.add_init_script("if (!localStorage.getItem('changes-trainer-v1')) localStorage.setItem('changes-trainer-v1', %s)" % json.dumps(json.dumps(saved)))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
    pg.click('#set-go'); pg.wait_for_timeout(600)
    print("today's set   : brief", pg.is_visible('#brief'), '| demo playing', playing(pg), '|', pg.inner_text('#b-where')[:40])
    if not pg.is_visible('#brief') or playing(pg): errors.append('a set opened with a demo')
    ctx.close()

    # ---------- the card and the demo's lesson card at five sizes
    FLOOR = "(() => { const t = document.getElementById('transport').getBoundingClientRect(); return t.height ? t.top + 1 : innerHeight + 0.5; })()"
    for name, w, h, touch in SIZES:
        pg = page(b, "window.__ctDemoBars = 1", w, h, touch)
        pg.click('[data-place="new"]'); pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(300)
        pg.locator('.d-btns [data-act="start"]').scroll_into_view_if_needed(); pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(1400)
        on = lambda sel: pg.evaluate("(sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= FLOOR && r.left >= 0 && r.right <= innerWidth + 0.5 && r.height >= (matchMedia('(pointer: coarse)').matches ? 40 : 24); })".replace('FLOOR', FLOOR), sel)
        d = on('#cs-demoskip, #cs-leave') + [pg.is_visible('#play')]
        pg.screenshot(path='/tmp/shots/demo-play-%dx%d.png' % (w, h))
        pg.wait_for_selector('#demo:visible', timeout=40000)
        cbtn = on('#demo button')
        side = pg.evaluate('document.documentElement.scrollWidth > innerWidth')
        print('%-18s: while it plays, Skip the demo, Course and Play on screen %s | card buttons on screen %s | sideways %s | transport under the card %s' % (name, d, cbtn, side, pg.is_visible('#transport')))
        pg.screenshot(path='/tmp/shots/demo-card-%dx%d.png' % (w, h))
        if not all(d) or len(d) != 3 or not all(cbtn) or len(cbtn) != 4 or side: errors.append('%s: demo controls off screen' % name)
        pg.context.close()
    b.close()
print('ERRORS:', errors)
