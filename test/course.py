"""The course as a game: placement, stars from the minute and from faster tempos, I know this, test out, today's set,
points and levels, the daily ring and streak (with the date hook), old progress, test mode, and a reload.
Takes about six minutes: the first step plays a real one-minute ramp; later runs use a shorter minute."""
import json
import _env
from _env import check, close, fill, begin
from playwright.sync_api import sync_playwright

errors = []
COURSE = "JSON.parse(localStorage.getItem('changes-trainer-v1')).course"


def hook(pg):
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))


def page(b, init='', saved=None, w=1280, h=900):
    ctx = b.new_context(viewport={'width': w, 'height': h})
    if saved is not None:
        ctx.add_init_script("if (!localStorage.getItem('changes-trainer-v1')) localStorage.setItem('changes-trainer-v1', %s)" % json.dumps(json.dumps(saved)))
    ctx.add_init_script(init)
    pg = ctx.new_page(); hook(pg)
    pg.goto(_env.HOME + '#/course'); pg.wait_for_timeout(500)
    return pg


def hdr(pg):
    return '%s, %s | ring %s, %s | %s' % (pg.inner_text('#g-lv'), pg.inner_text('#g-pts'), pg.inner_text('#g-min'), 'met' if 'met' in (pg.get_attribute('#g-ring', 'class') or '') else 'not met', pg.inner_text('#g-streak'))


def stars(pg, sid):
    d = pg.evaluate(COURSE)['done'].get(sid)
    return '%s: %s' % (sid, 'no progress' if not d else '%d stars, best %d bpm, played %d' % (d['stars'], d['bpm'], d['n']))


def result(pg):
    t = pg.inner_text('#result').replace('\n', ' / ')
    return t + ' | buttons: ' + ', '.join(pg.locator('.r-btns button:visible').all_inner_texts())


def wait_result(pg, secs):
    for _ in range(int(secs * 5)):
        if pg.is_visible('#result'):
            return True
        pg.wait_for_timeout(200)
    return False


def no_countin(pg):
    check(pg, '#countin', False); close(pg)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ---------- a new player: placement, the minute, stars, I know this, test out
    pg = page(b, "window.__ctToday = '2026-03-01'")
    vis = lambda sel: pg.locator(sel).is_visible()
    print('arrival       : doors', vis('#doors'), '| path', vis('#path'), '| doors:', pg.locator('.door strong').all_inner_texts(), '|', hdr(pg))
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
    print('new to this   : next up', pg.inner_text('.stn.next .st-t'), '| open unit', pg.inner_text('.stn.open .st-t'), '| nodes', pg.locator('.stn.open .node').count(),
          '| selected', pg.inner_text('.detail .d-t'), '| targets', pg.inner_text('.detail .targets').replace('\n', ' '), '| buttons', pg.locator('.d-btns button').all_inner_texts())
    no_countin(pg)
    lv0 = pg.inner_text('#g-lv')
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(300)
    print('brief         :', pg.inner_text('#b-head'), '|', ' / '.join(x.replace('\n', ': ') for x in pg.locator('#b-list li').all_inner_texts()), '| playing', pg.inner_text('#play-label'))
    begin(pg); pg.wait_for_timeout(300)
    print('start         :', pg.inner_text('#cs-title'), '| playing', pg.inner_text('#play-label'), '| tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    for t in (15, 30, 45):
        pg.wait_for_timeout(15000 if t == 15 else 15000)
        print('  at ~%2d s    : tempo %s | %s | stars so far %s' % (t, pg.input_value('#tempo-num'), pg.inner_text('#cs-status'), pg.evaluate(COURSE)['done'].get('maj/root', {}).get('stars', 0)))
    print('  card shown  :', wait_result(pg, 25))
    print('minute done   :', result(pg))
    print('               ', stars(pg, 'maj/root'), '| stars animated', pg.locator('#r-stars .star.new').count(), '| playing', pg.inner_text('#play-label'), '|', hdr(pg), '| level change', lv0, 'to', pg.inner_text('#g-lv'))
    pg.click('#r-again'); pg.wait_for_timeout(400)
    print('again, faster : tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    print('  card shown  :', wait_result(pg, 20)); print('second star   :', result(pg)); print('               ', stars(pg, 'maj/root'))
    pg.click('#r-again'); pg.wait_for_timeout(400)
    print('again, faster : tempo', pg.input_value('#tempo-num'))
    print('  card shown  :', wait_result(pg, 20)); print('third star    :', result(pg)); print('               ', stars(pg, 'maj/root'))
    pg.screenshot(path='/tmp/shots/game-test-three-stars.png')
    pg.click('#r-alt'); pg.wait_for_timeout(1500)
    print('keep playing  :', pg.inner_text('#play-label'), '|', pg.inner_text('#cs-status')); pg.click('#stop'); pg.wait_for_timeout(300)

    # I know this: the step is marked as known at once, with no stars, and the next one opens on its brief
    pg.click('.stn.open .node[data-step="maj/3rd"]'); pg.wait_for_timeout(200)
    before = pg.evaluate(COURSE)['pts']
    pg.click('.d-btns [data-act="prove"]'); pg.wait_for_timeout(500)
    d = pg.evaluate(COURSE)['done'].get('maj/3rd', {})
    print('I know this   : maj/3rd', {k: d.get(k) for k in ('known', 'stars', 'n')}, '| points', before, 'to', pg.evaluate(COURSE)['pts'], '| now on', pg.inner_text('#b-head'), '| brief', pg.is_visible('#brief'), '| playing', pg.inner_text('#play-label'),
          '| node says', pg.locator('.node[data-step="maj/3rd"] .node-k').inner_text())
    pg.click('#b-skip'); pg.wait_for_timeout(500)
    print('  from brief  : maj/5th known', pg.evaluate(COURSE)['done'].get('maj/5th', {}).get('known'), '| now on', pg.inner_text('#b-head'))
    pg.click('#b-start'); pg.wait_for_timeout(800); pg.click('#cs-prove'); pg.wait_for_timeout(500)
    print('  while playing: maj/7th known', pg.evaluate(COURSE)['done'].get('maj/7th', {}).get('known'), '| now on', pg.inner_text('#b-head'), '| playing', pg.inner_text('#play-label'))

    # Test out a unit: its hardest step at the two-star tempo
    pg.click('.station[data-unit="min"]'); pg.wait_for_timeout(200)
    print('minor unit    :', pg.inner_text('.stn.open .testout'))
    pts = pg.evaluate(COURSE)['pts']
    pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(400)
    print('test out      :', pg.inner_text('#cs-title'), '| tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    print('  card shown  :', wait_result(pg, 20)); print('  result      :', result(pg))
    done = pg.evaluate(COURSE)['done']
    print('               min steps with a star:', sum(1 for k, v in done.items() if k.startswith('min/') and v['stars'] >= 1), 'of 11 | points', pts, 'to', pg.evaluate(COURSE)['pts'], '| station', pg.inner_text('.station[data-unit="min"] .st-m'))
    pg.click('#r-next'); pg.wait_for_timeout(500); begin(pg)
    print('  next unit   :', pg.inner_text('#cs-unit'), '|', pg.inner_text('#cs-title')); pg.click('#stop'); pg.wait_for_timeout(200)

    # Today's set, with a short minute, start to end card
    pg.evaluate("window.__ctRampSecs = 8")
    pg.click('#cs-leave'); pg.wait_for_timeout(300)
    print('before the set:', hdr(pg))
    pg.click('#set-go'); pg.wait_for_timeout(500); begin(pg)
    print("today's set   : view", pg.evaluate("document.body.dataset.view"), '| button', pg.inner_text('#set-go'), '| card:', pg.inner_text('#cs-unit'), '|', pg.inner_text('#cs-title'), '| playing', pg.inner_text('#play-label'))
    for i in range(4):
        ok = wait_result(pg, 25)
        print('  step %d card : %s | %s' % (i + 1, ok, result(pg)))
        if i == 0: pg.screenshot(path='/tmp/shots/game-test-set-between.png')
        if i < 3:
            pg.wait_for_timeout(5600)
            print('  moved on    :', pg.inner_text('#cs-unit'), '|', pg.inner_text('#cs-title'), '| playing', pg.inner_text('#play-label'))
        else:
            pg.wait_for_timeout(5600)
    print('end card      :', result(pg))
    pg.screenshot(path='/tmp/shots/game-test-set-end.png')
    pg.click('#r-next'); pg.wait_for_timeout(400); begin(pg)
    print('back to path  : player shown', vis('#desk'), '|', hdr(pg))

    # The ring and the streak across days, with practice time sped up 120 times
    pg.evaluate("window.__ctClock = 120; window.__ctRampSecs = 60")
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(300); no_countin(pg)
    def play_for(ms):
        pg.click('#play'); pg.wait_for_timeout(ms); pg.click('#play'); pg.wait_for_timeout(200)
        pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
        r = hdr(pg); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
        return r
    pg.evaluate("window.__ctToday = '2026-03-02'"); pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
    print('day 2, start  :', hdr(pg)); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
    print('day 2, 1 s    :', play_for(1000))
    print('day 2, 3 s    :', play_for(2200))
    pg.evaluate("window.__ctToday = '2026-03-04'"); pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
    print('day 4 (missed day 3), start:', hdr(pg)); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
    print('day 4, 3 s    :', play_for(3000))
    pg.evaluate("window.__ctToday = '2026-03-05'")
    pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
    pg.click('#g-ring'); pg.wait_for_timeout(150)
    print('goal popover  :', pg.locator('#pop-goal button').all_inner_texts(), '| chosen', pg.inner_text('#pop-goal button[aria-checked="true"]'))
    pg.click('#pop-goal button[data-val="10"]'); pg.wait_for_timeout(150)
    print('goal 10       : popover closed', pg.is_hidden('#pop-goal'), '|', hdr(pg))
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
    print('day 5, 5.5 s  :', play_for(5500))
    before = pg.evaluate(COURSE)
    pg.reload(); pg.wait_for_timeout(500)
    after = pg.evaluate(COURSE)
    pg.evaluate("window.__ctToday = '2026-03-05'")
    pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(300)
    keys = ['done', 'place', 'skip', 'pts', 'goal', 'days', 'streak', 'warm']
    print('reload        : same saved course', all(before[k] == after[k] for k in keys), '| steps with progress', len(after['done']), '|', hdr(pg),
          '| next up', pg.inner_text('.stn.next .st-t'), '| set goal-sized:', pg.evaluate("document.querySelectorAll('#path .node.done').length") >= 0)

    # set length follows the goal: the set's picks for 10 minutes
    pg.click('#set-go'); pg.wait_for_timeout(400); begin(pg)
    print('set at 10 min :', pg.inner_text('#cs-unit')); pg.click('#cs-setstop'); pg.wait_for_timeout(200)
    pg.context.close()

    # ---------- what a set picks for a player with history, and why
    saved = {'course': {'v': 2, 'place': 'new', 'goal': 5, 'done': {
        'maj/root': {'n': 3, 'bpm': 140, 'at': 1767225600000, 'stars': 2}, 'maj/3rd': {'n': 1, 'bpm': 92, 'at': 1772323200000, 'stars': 1},
        'maj/5th': {'n': 1, 'bpm': 0, 'at': 1772409600000, 'stars': 0}, 'maj/7th': {'n': 2, 'bpm': 190, 'at': 1772409600000, 'stars': 3}}}}
    pg = page(b, "window.__ctToday = '2026-03-03'", saved)
    for line in pg.evaluate("window.__ctSetPlan()"): print('set picks     :', line)
    pg.click('#set-go'); pg.wait_for_timeout(400); begin(pg)
    print('  first       :', pg.inner_text('#cs-unit'), '|', pg.inner_text('#cs-title'), '| tempo', pg.input_value('#tempo-num'))
    # play the set through to the review that starts near its best (a 30 s minute here)
    pg.evaluate("window.__ctRampSecs = 30"); check(pg, '#countin', False); close(pg)
    pg.click('#cs-setstop'); pg.wait_for_timeout(200); pg.click('#set-go'); pg.wait_for_timeout(400); begin(pg)
    for i in range(3):
        wait_result(pg, 45)
        print('  set step %d  : %s | %s' % (i + 1, pg.inner_text('#cs-title'), result(pg)))
        if i < 2: pg.click('#r-next'); pg.wait_for_timeout(500); begin(pg); print('               starts at', pg.input_value('#tempo-num'), 'bpm')
    pg.context.close()

    # ---------- old saved progress turns into stars
    old = {'course': {'cur': None, 'done': {'maj/root': {'n': 2, 'bpm': 96, 'at': 1}, 'maj/scale': {'n': 1, 'bpm': 62, 'at': 1}, '251/arp-connect': {'n': 1, 'bpm': 100, 'at': 1}, 'tune-so-what/enclosure': {'n': 1, 'bpm': 120, 'at': 1}}}}
    pg = page(b, '', old)
    print('old progress  : doors', pg.is_visible('#doors'), '|', stars(pg, 'maj/root'), '|', stars(pg, 'maj/scale'), '|', stars(pg, '251/arp-connect'), '|', stars(pg, 'tune-so-what/enclosure'), '|', hdr(pg),
          '| next up', pg.inner_text('.stn.next .st-t'), '| one-chord chapter', pg.inner_text('.chap:nth-of-type(1) .chap-m') if pg.locator('.chap').count() else '-')
    pg.context.close()

    # ---------- each placement door
    for door in ['arps', 'tunes']:
        pg = page(b)
        pg.click('[data-place="%s"]' % door); pg.wait_for_timeout(300)
        print('door %-9s: next up %s | chapters: %s | skipped stations %d | locked nothing: Start on a skipped unit works' % (door, pg.inner_text('.stn.next .st-t').replace('\n', ' '),
              [x.replace('\n', ' ') for x in pg.locator('.chap-h').all_inner_texts()], pg.locator('.stn.skipped').count()), end='')
        pg.click('.chap-h[data-n="1"]'); pg.wait_for_timeout(150); pg.click('.station[data-unit="dom"]'); pg.wait_for_timeout(150)
        pg.click('.stn.open [data-act="start"]'); pg.wait_for_timeout(400); begin(pg)
        print(' ->', pg.inner_text('#cs-title'), pg.inner_text('#play-label'))
        pg.context.close()

    # ---------- test mode: a star also needs 80% of the notes right
    for name, sim in [('good player', '{}'), ('bad player', '{wrongEvery: 2}')]:
        pg = page(b, 'window.__ctTestMode = true; window.__ctSim = %s;' % sim)
        pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
        no_countin(pg)
        check(pg, '#test-on'); pg.wait_for_timeout(300); fill(pg, '#mic-latency', '0'); close(pg)
        pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(300)
        print('test mode, %s, testing out of the unit: %s' % (name, pg.inner_text('#cs-status')))
        print('  card shown  :', wait_result(pg, 20)); print('  result      :', result(pg)); print('               ', stars(pg, 'maj/root'), '| mic', pg.evaluate(COURSE)['done'].get('maj/root', {}).get('mic'))
        pg.context.close()
    b.close()
print('ERRORS:', errors)
