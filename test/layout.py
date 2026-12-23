"""The layout's quality floor at five sizes, templates under More, and old saved layouts loading cleanly."""
import json
import _env
from _env import show, pick, select, check, fill, click, close, checked
from playwright.sync_api import sync_playwright
URL = _env.URL
errors = []
SIZES = [('phone', 390, 844, True), ('phone on its side', 844, 390, True), ('tablet', 820, 1180, True), ('tablet on its side', 1180, 820, False), ('desktop', 1440, 900, False)]
CHIPS = ['material', 'subdiv', 'dir', 'mode', 'startTone']
SHEETS = [('tune', '#tune-btn'), ('saved', '#open-saved'), ('sound', '#open-sound'), ('help', '#open-help')]

def hook(pg):
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))

# every visible thing you can tap, and the ones smaller than 40 px either way
SMALL = """() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); };
  const els = [...document.querySelectorAll('button, a[href], select, input:not([type=checkbox]), textarea, summary, label.check')].filter(vis)
    .filter((e) => !e.closest('label.check') || e.matches('label.check'));
  const small = els.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 39.5 || r.width < 39.5; })
    .map((e) => (e.id || e.dataset.val || e.dataset.pane || e.dataset.line || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  return { count: els.length, small };
}"""
# Play on screen and not covered by anything
PLAY = """() => { const b = document.getElementById('play'), r = b.getBoundingClientRect();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return r.top >= 0 && r.bottom <= innerHeight && !!at && b.contains(at); }"""
INSIDE = """(id) => { const r = document.getElementById(id).getBoundingClientRect();
  return r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.height > 20; }"""
ACTIVE = "() => { const a = document.activeElement; return a ? (a.id || a.dataset.chip || a.dataset.open || a.tagName) : '-'; }"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ---------- the quality floor at each size
    for name, w, h, touch in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch and w < 600)
        pg = ctx.new_page(); hook(pg)
        pg.goto(URL); pg.wait_for_timeout(500)
        coarse = pg.evaluate("matchMedia('(pointer: coarse)').matches")
        sideways = pg.evaluate('document.documentElement.scrollWidth > innerWidth')
        t = pg.evaluate(SMALL)
        fb_on_screen = pg.evaluate("(() => { const r = document.getElementById('fb').getBoundingClientRect(), t = document.getElementById('transport').getBoundingClientRect(); return r.bottom <= t.top + 1 && r.top >= 0; })()")
        print(f'{name} {w}x{h}: coarse {coarse} | sideways {sideways} | play reachable {pg.evaluate(PLAY)} | fretboard above the transport {fb_on_screen} | page height {pg.evaluate("document.documentElement.scrollHeight")}')
        print('   targets:', t['count'], '| under 40 px:', t['small'] if coarse else '(not a touch screen)')
        # popovers: open in the window, close with Esc (focus back on the chip) and with an outside click
        res = []
        for key in CHIPS:
            chip = pg.locator(f'.chip[data-chip="{key}"]')
            if not chip.is_visible(): res.append(key + ' hidden'); continue
            pid = chip.get_attribute('data-open')
            chip.click(); pg.wait_for_timeout(150)
            opened, inside = pg.is_visible('#' + pid), pg.evaluate(INSIDE, pid)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(60)
            esc, focus = pg.is_hidden('#' + pid), pg.evaluate(ACTIVE)
            chip.click(); pg.wait_for_timeout(100); pg.mouse.click(3, 3); pg.wait_for_timeout(60)
            res.append(f"{key} {'ok' if opened and inside and esc and focus == key and pg.is_hidden('#' + pid) else 'FAIL open %s inside %s esc %s focus %s' % (opened, inside, esc, focus)}")
        print('   popovers:', ', '.join(res))
        # choosing in a popover closes it and changes the chip
        pick(pg, 'subdiv', 'triplet'); pg.wait_for_timeout(60)
        print('   choose  : popover closed', pg.is_hidden('#pop-subdiv'), '| chip says', pg.inner_text('.chip[data-chip="subdiv"]'), '| focus on', pg.evaluate(ACTIVE))
        res = []
        for sh, opener in SHEETS:
            pg.click(opener); pg.wait_for_timeout(250)
            opened, inside = pg.is_visible('#sheet-' + sh), pg.evaluate(INSIDE, 'sheet-' + sh)
            over_tp = pg.evaluate("(id) => document.getElementById(id).getBoundingClientRect().bottom > document.getElementById('transport').getBoundingClientRect().top + 1", 'sheet-' + sh)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(60)
            esc, focus = pg.is_hidden('#sheet-' + sh), pg.evaluate(ACTIVE)
            pg.click(opener); pg.wait_for_timeout(200); pg.mouse.click(3, 3); pg.wait_for_timeout(60)
            res.append(f"{sh} {'ok' if opened and inside and not over_tp and esc and focus == opener[1:] and pg.is_hidden('#sheet-' + sh) else 'FAIL open %s inside %s over transport %s esc %s focus %s' % (opened, inside, over_tp, esc, focus)}")
        print('   sheets  :', ', '.join(res))
        # nothing hides under the transport: the end of the paper can sit above it
        pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)'); pg.wait_for_timeout(100)
        print('   bottom  : paper ends above the transport', pg.evaluate("document.getElementById('paper').getBoundingClientRect().bottom <= document.getElementById('transport').getBoundingClientRect().top + 1"))
        # the paper's tabs or panes; a loop by tapping bars
        if pg.locator('.paper-tabs').is_visible():
            pg.click('.paper-tabs [data-pane="staff"]'); pg.wait_for_timeout(100)
            staff_shown = pg.is_visible('#staff') and pg.is_hidden('#tab') and pg.is_hidden('#chart')
            pg.click('.paper-tabs [data-pane="chart"]'); pg.wait_for_timeout(100)
            print('   paper   : tabs; notation alone', staff_shown, '| chart back', pg.is_visible('#chart'))
        else:
            pg.click('.switch [data-line="staff"]'); pg.wait_for_timeout(100)
            print('   paper   : side by side; chart and notation', pg.is_visible('#chart') and pg.is_visible('#staff'), '| tab hidden', pg.is_hidden('#tab'))
        pg.evaluate('window.scrollTo(0, 0)')
        pg.locator('.bar').nth(2).click(); pg.locator('.bar').nth(3).click(); pg.wait_for_timeout(100)
        print('   loop    :', pg.inner_text('#loop-info'), '| transport chip', pg.is_visible('#loop-clear'), '| play reachable', pg.evaluate(PLAY))
        pg.screenshot(path='shot-layout-%dx%d.png' % (w, h))
        ctx.close()

    # ---------- the course page at each size: placement, the path, the brief, the first pass, the question, the stepper,
    # practice and the test out's result card
    # the floor of the usable window: the top of the transport, or the window's own bottom where the transport is away
    # (the course path, the brief and the question have no transport)
    FLOOR = "(() => { const t = document.getElementById('transport').getBoundingClientRect(); return t.height ? t.top + 1 : innerHeight + 0.5; })()"
    ONSCREEN = """(sel) => { const e = document.querySelector(sel); if (!e) return 'missing'; const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= FLOOR && r.height > 0; }""".replace('FLOOR', FLOOR)
    ALL_ON = "(sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent).map((e) => e.id || e.dataset.ans || e.textContent.trim())"
    for name, w, h, touch in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch and w < 600)
        ctx.add_init_script("window.__ctPassBars = 2; window.__ctNoDemo = true")
        pg = ctx.new_page(); hook(pg)
        pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
        coarse = pg.evaluate("matchMedia('(pointer: coarse)').matches")
        def floor(tag):
            t = pg.evaluate(SMALL)
            bar = pg.is_visible('#transport')
            side = pg.evaluate('document.documentElement.scrollWidth > innerWidth'); play = pg.evaluate(PLAY) if bar else None
            print(f'   {tag:9}: sideways', side, '| play reachable', play if bar else 'no transport here', '| under 40 px:', t['small'] if coarse else '(not touch)')
            if side or play is False or (coarse and t['small']): errors.append('%s %s: sideways %s, play %s, small %s' % (name, tag, side, play, t['small']))
            if bar != (tag in ('pass', 'practice', 'result')): errors.append('%s %s: transport shown %s' % (name, tag, bar))
        def onscreen(sel):
            ids = pg.evaluate(ALL_ON, sel)
            shown = [x for x in pg.locator(sel).all() if x.is_visible()]
            off = [ids[i] for i, x in enumerate(shown) if not pg.evaluate("(e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= FLOOR; }".replace('FLOOR', FLOOR), x.element_handle())]
            if off or not shown: errors.append('%s: %s off screen or missing: %s' % (name, sel, off))
            return '%d on screen%s' % (len(shown) - len(off), '' if not off else ', OFF SCREEN: %s' % off)
        print(f'course {name} {w}x{h}:')
        floor('doors')
        print('              doors on screen', all(pg.evaluate(ONSCREEN, '.door[data-place="%s"]' % d) for d in ['new', 'arps', 'tunes']))
        pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
        floor('path')
        print('              ring', pg.evaluate(ONSCREEN, '#g-ring'), "| today's set hidden before the first step", pg.is_hidden('#set-go'), '| next station', pg.evaluate(ONSCREEN, '.stn.next .station'),
              '| Start', pg.evaluate(ONSCREEN, '.d-btns [data-act="start"]'), '| path hidden parts:', 'targets' if pg.locator('.targets').count() else 'none')
        pg.click('#g-ring'); pg.wait_for_timeout(150); op = pg.is_visible('#pop-goal'); ins = pg.evaluate(INSIDE, 'pop-goal')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(60); esc = pg.is_hidden('#pop-goal'); foc = pg.evaluate(ACTIVE)
        pg.click('#g-ring'); pg.wait_for_timeout(100); pg.mouse.click(w - 3, h // 2); pg.wait_for_timeout(60)
        print('              goal popover: open', op, '| inside', ins, '| Esc', esc, '| focus back', foc, '| outside click closes', pg.is_hidden('#pop-goal'))
        check(pg, '#countin', False); close(pg)
        if not pg.evaluate(ONSCREEN, '#course-next') or pg.inner_text('.d-t') not in pg.get_attribute('#course-next', 'aria-label'):
            errors.append('%s: next lesson shortcut is off screen or unnamed' % name)
        pg.click('#course-next'); pg.wait_for_timeout(500)
        floor('brief')
        print('              brief buttons:', onscreen('#brief button'))
        for _ in range(30):
            if not pg.is_enabled('#b-up'):
                break
            pg.click('#b-up')
        pg.click('#b-start'); pg.wait_for_timeout(600)
        floor('pass')
        if not pg.evaluate(ONSCREEN, '#fb'):
            errors.append('%s: course fretboard under the transport' % name)
        pg.wait_for_selector('#ask:not([hidden])', timeout=20000); pg.wait_for_timeout(300)
        floor('question')
        print('              answers:', onscreen('#ask button'), '| focus on', pg.evaluate("document.activeElement.dataset.ans || document.activeElement.id"))
        pg.click('[data-ans="fast"]'); pg.wait_for_timeout(300)
        floor('stepper')
        print('              stepper buttons:', onscreen('#ask button'))
        pg.click('[data-ans="fast"]') if pg.is_visible('[data-ans="fast"]') else None
        pg.click('#a-main'); pg.wait_for_timeout(600)
        floor('practice')
        print('              practice controls:', onscreen('#cs-next, #cs-slower, #cs-check, #cs-mark, #cs-leave'), '| path away in a lesson', pg.is_hidden('#path'), '| Reach and labels away', pg.is_hidden('.stage-tools .seg') and pg.is_hidden('.stage-tools .chip'))
        pg.click('#stop'); pg.wait_for_timeout(200); pg.click('#cs-leave'); pg.wait_for_timeout(200)
        print('              back on the path:', pg.is_visible('#path'), "| today's set", pg.evaluate(ONSCREEN, '#set-go'), '| transport away', pg.is_hidden('#transport'))
        pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(400)
        for _ in range(120):
            if pg.is_visible('#result'): break
            pg.wait_for_timeout(200)
        floor('result')
        print('              result card on screen', pg.evaluate(ONSCREEN, '#r-next'), '| focus on', pg.evaluate(ACTIVE))
        pg.screenshot(path='shot-course-%dx%d.png' % (w, h))
        ctx.close()

    # ---------- state survives a reload; old saved layouts load and are dropped
    ctx = b.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True)
    pg = ctx.new_page(); hook(pg)
    pg.add_init_script("""if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
      localStorage.setItem('changes-trainer-v1', JSON.stringify({ songId: 'solar', tempo: 132, order: ['line-fold', 'stage-fold', 'bogus'], folds: { 'tune-fold': true, 'play-fold': false }, view: 'practice' })); }""")
    pg.goto(URL); pg.wait_for_timeout(500)
    print('old layout   : tune', pg.inner_text('#tune-name'), '| tempo', pg.input_value('#tempo-num'), '| errors so far', len(errors))
    pick(pg, 'material', 'scale'); pg.click('.paper-tabs [data-pane="staff"]'); pg.click('#tempo-up'); pg.click('#pos-up')
    pick(pg, 'span', '6'); pick(pg, 'labels', 'note')
    before = [checked(pg, 'material'), pg.get_attribute('#paper', 'data-show'), pg.input_value('#tempo-num'), pg.inner_text('#pos-out'), pg.inner_text('.chip[data-chip="span"]'), checked(pg, 'labels')]
    pg.reload(); pg.wait_for_timeout(500)
    after = [checked(pg, 'material'), pg.get_attribute('#paper', 'data-show'), pg.input_value('#tempo-num'), pg.inner_text('#pos-out'), pg.inner_text('.chip[data-chip="span"]'), checked(pg, 'labels')]
    saved = pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1'))")
    print('reload       :', after, '| same', before == after, '| order/folds left in storage', 'order' in saved or 'folds' in saved)
    ctx.close()

    # ---------- templates live under More and follow you to another tune
    pg = b.new_context(viewport={'width': 1180, 'height': 820}).new_page(); hook(pg)
    pg.goto(URL); pg.wait_for_timeout(500)
    sel = lambda: pg.evaluate("document.querySelector('#tpl-select option:checked').textContent")
    print('template at load     :', sel(), '| More chip', pg.inner_text('#more-chip'))
    select(pg, '#tpl-select', label='Arpeggios up from the 3rd, 8ths'); print('picked starter       :', sel(), '| start on', checked(pg, 'startTone'), '| chip', pg.inner_text('.chip[data-chip="startTone"]'))
    pick(pg, 'subdiv', 'triplet'); print('after changing rhythm:', sel(), '| delete shown', pg.evaluate("!document.getElementById('tpl-delete').hidden"))
    click(pg, '#tpl-save-open'); pg.click('#tpl-save'); print('no name              :', pg.inner_text('#tpl-msg'))
    pg.fill('#tpl-name', 'From the 3rd, triplets'); pg.press('#tpl-name', 'Enter'); print('saved                :', sel(), '|', pg.inner_text('#tpl-msg'), '| delete shown', pg.is_visible('#tpl-delete'))
    select(pg, '#song', 'stella-by-starlight'); close(pg); pg.click('#pos-up'); pg.click('#pos-up')
    select(pg, '#tpl-select', label='Connected scales, 8ths'); select(pg, '#tpl-select', label='From the 3rd, triplets')
    print('on another tune      :', pg.inner_text('#tune-name'), '|', sel(), '|', pg.inner_text('#pos-out'), '|', checked(pg, 'subdiv'), '| start on', checked(pg, 'startTone'))
    click(pg, '#tpl-delete'); print('template deleted     :', pg.inner_text('#tpl-msg'), '| now', sel())
    pick(pg, 'approach', 'below'); print('More with a setting  :', pg.get_attribute('#more-chip', 'class'), '|', pg.get_attribute('#more-chip', 'aria-label'))
    close(pg)
    print('chip sentence        :', ' / '.join(pg.locator('#pattern-row .chip:visible').all_inner_texts()))
    pick(pg, 'mode', 'connect'); print('connected            :', ' / '.join(pg.locator('#pattern-row .chip:visible').all_inner_texts()))
    pg.locator('.bar').nth(0).click(); pg.locator('.bar').nth(2).click()
    fill(pg, '#ex-name', 'Stella 1-3, 3rds in triplets', False); pg.click('#ex-save')
    print('exercise             :', pg.inner_text('#ex-current'), '|', pg.inner_text('#ex-sum'), '|', pg.inner_text('#loop-info'))
    check(pg, '#trainer-on'); print('trainer summary      :', pg.inner_text('#trainer-sum'))
    select(pg, '#style', 'bossa'); check(pg, '#countin', False); print('sound summary        :', pg.inner_text('#sound-sum'))
    pg.click('#play'); pg.wait_for_timeout(1500); print('playing              :', pg.inner_text('#trainer-sum'), '|', pg.inner_text('#now-label')); pg.click('#play')
    b.close()
print('ERRORS:', errors)
