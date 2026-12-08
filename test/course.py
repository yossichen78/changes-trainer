"""The course as an adaptive game: the brief's tempo, the first pass, the question and its three answers, "Again, faster",
the slower-tempo stepper, practice (rising, Slower, Move on, the mark), stars by tempo held, the doors' base tempos,
today's set (the question timing out, and each answer), old saved progress, a reload in the middle of practice,
"I know this", test out, the ring and the streak, and test mode. Takes about five minutes."""
import json
import _env
from _env import check, close, fill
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


def course(pg):
    return pg.evaluate(COURSE)


def base(pg):
    return course(pg)['base']


def hdr(pg):
    return '%s, %s | ring %s, %s | %s' % (pg.inner_text('#g-lv'), pg.inner_text('#g-pts'), pg.inner_text('#g-min'), 'met' if 'met' in (pg.get_attribute('#g-ring', 'class') or '') else 'not met', pg.inner_text('#g-streak'))


def rec(pg, sid):
    d = course(pg)['done'].get(sid)
    if not d:
        return sid + ': no progress'
    return '%s: %d stars, best %d bpm, played %d%s%s' % (sid, d['stars'], d['bpm'], d['n'], ', known' if d.get('known') else '', ', marked' if d.get('more') else '')


def ask(pg):
    return pg.inner_text('#ask').replace('\n', ' / ')


def wait_ask(pg, secs):
    for _ in range(int(secs * 5)):
        if pg.is_visible('#ask'):
            pg.wait_for_timeout(150)
            return True
        pg.wait_for_timeout(200)
    return False


def wait_result(pg, secs):
    for _ in range(int(secs * 5)):
        if pg.is_visible('#result'):
            return True
        pg.wait_for_timeout(200)
    return False


def no_countin(pg):
    check(pg, '#countin', False); close(pg)


def to_tempo(pg, bpm):
    """Press the brief's plus or minus until the first pass is at `bpm` (or as close as the limits allow)."""
    for _ in range(80):
        now = int(pg.inner_text('#b-bpm'))
        if now == bpm: break
        btn = '#b-up' if now < bpm else '#b-down'
        if pg.is_disabled(btn): break
        pg.click(btn)


def open_step(pg, sid):
    unit = sid.split('/')[0]
    pg.evaluate("u => { const h = [...document.querySelectorAll('.chap-h')]; h.forEach(x => { if (x.getAttribute('aria-expanded') !== 'true') x.click(); }); }", unit)
    pg.wait_for_timeout(100)
    if not pg.locator('.stn.open .station[data-unit="%s"]' % unit).count():
        pg.click('.station[data-unit="%s"]' % unit); pg.wait_for_timeout(150)
    pg.click('.node[data-step="%s"]' % sid); pg.wait_for_timeout(150)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(300)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ---------- the doors seed the base tempos
    for door in ['new', 'arps', 'tunes']:
        pg = page(b)
        pg.click('[data-place="%s"]' % door); pg.wait_for_timeout(300)
        bs = base(pg)
        print('door %-6s   : base tempos half %d, quarter %d, 8ths %d, triplets %d | next up %s' % (door, bs['half'], bs['quarter'], bs['eighth'], bs['triplet'], pg.inner_text('.stn.next .st-t').replace('\n', ' ')))
        pg.click('.stn.open [data-act="start"]'); pg.wait_for_timeout(400)
        print('               first step brief:', pg.inner_text('#b-head'), '|', pg.inner_text('.b-tempo').replace('\n', ' '), '|', pg.inner_text('#b-tnote'))
        pg.context.close()

    # ---------- a new player: the brief, a real first pass on a drill, the question, each answer
    pg = page(b, "window.__ctToday = '2026-03-01'")
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
    no_countin(pg)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(300)
    print('brief         :', pg.inner_text('#b-head'), '|', pg.inner_text('.b-tempo').replace('\n', ' '), '| playing', pg.inner_text('#play-label'), '| buttons', pg.locator('#brief button:visible').all_inner_texts())
    pg.click('#b-up'); pg.click('#b-up'); pg.wait_for_timeout(100)
    print('  plus twice  :', pg.inner_text('#b-bpm'), 'bpm | saved half-note base', base(pg)['half'], '| transport tempo', pg.input_value('#tempo-num'))
    pg.click('#b-down'); pg.wait_for_timeout(100)
    print('  minus once  :', pg.inner_text('#b-bpm'), 'bpm | saved half-note base', base(pg)['half'])
    to_tempo(pg, 999)
    print('  up to limit :', pg.inner_text('#b-bpm'), 'bpm | plus disabled', pg.is_disabled('#b-up'))
    pg.click('#b-start'); pg.wait_for_timeout(300)
    seen = []
    for i in range(40):
        st = pg.inner_text('#cs-status')
        if not seen or seen[-1][0] != st: seen.append((st, pg.input_value('#tempo-num'), round(i * 0.75, 1)))
        if pg.is_visible('#ask'): break
        pg.wait_for_timeout(750)
    for st, t, s in seen: print('  first pass  : %5.1f s | tempo %s | %s' % (s, t, st))
    print('  question    :', wait_ask(pg, 10), '|', ask(pg))
    print('               ', rec(pg, 'maj/root'), '|', hdr(pg), '| playing', pg.inner_text('#play-label'))
    b0 = base(pg)['half']
    pg.click('[data-ans="easy"]'); pg.wait_for_timeout(300)
    print('Easy          :', ask(pg), '| half-note base', b0, 'to', base(pg)['half'], '(at its limit)')
    pg.click('#a-main'); pg.wait_for_timeout(400)
    print('  Next step   : brief for', pg.inner_text('#b-head'), '| first pass at', pg.inner_text('#b-bpm'))
    pg.context.close()

    # A short pass (__ctPassBars) for the rest of the answers: quarter notes, maj/triad
    pg = page(b, "window.__ctPassBars = 4; window.__ctToday = '2026-03-01'")
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300); no_countin(pg)
    open_step(pg, 'maj/triad')
    print('triad brief   :', pg.inner_text('.b-tempo').replace('\n', ' '), '| quarter-note base', base(pg)['quarter'])
    to_tempo(pg, 120); pg.click('#b-start')
    wait_ask(pg, 15)
    print('pass at 120   :', ask(pg), '|', rec(pg, 'maj/triad'))
    pg.click('[data-ans="easy"]'); pg.wait_for_timeout(200)
    print('Easy          : quarter-note base now', base(pg)['quarter'], '|', pg.inner_text('#a-facts'), '| buttons', pg.locator('#ask button:visible').all_inner_texts())
    pg.click('#a-alt'); pg.wait_for_timeout(500)
    print('Again, faster : tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    wait_ask(pg, 15)
    print('  question    :', ask(pg), '|', rec(pg, 'maj/triad'))
    pg.click('[data-ans="fast"]'); pg.wait_for_timeout(200)
    print('Too fast      :', ask(pg), '| stepper', pg.inner_text('#a-bpm'), '| base not yet changed', base(pg)['quarter'])
    pg.click('#a-down'); pg.click('#a-down'); pg.wait_for_timeout(100)
    print('  minus twice :', pg.inner_text('#a-bpm'), '|', pg.inner_text('#a-main'))
    for _ in range(30):
        if pg.is_disabled('#a-up'): break
        pg.click('#a-up')
    print('  plus to top :', pg.inner_text('#a-bpm'), '(the tempo just played) | plus disabled', pg.is_disabled('#a-up'))
    pg.click('#a-alt'); pg.wait_for_timeout(200)
    print('  Back        :', pg.inner_text('#a-head'), '| answers shown', pg.is_visible('#a-answers'))
    pg.click('[data-ans="fast"]'); pg.wait_for_timeout(200); pg.click('#a-down'); pg.wait_for_timeout(100)
    pick = pg.inner_text('#a-bpm')
    pg.click('#a-main'); pg.wait_for_timeout(600)
    print('  Practise at', pick, ': quarter-note base', base(pg)['quarter'], '| tempo', pg.input_value('#tempo-num'), '| playing', pg.inner_text('#play-label'), '|', pg.inner_text('#cs-status'))
    print('               lesson card:', pg.locator('.cs-btns button:visible').all_inner_texts())
    # practice rises each time round (4 bars)
    t0 = int(pg.input_value('#tempo-num')); temps = [t0]
    for _ in range(14):
        pg.wait_for_timeout(1000); t = int(pg.input_value('#tempo-num'))
        if t != temps[-1]: temps.append(t)
        if len(temps) >= 4: break
    print('practice      : tempos seen', temps, '|', pg.inner_text('#cs-status'))
    pg.click('#cs-slower'); pg.wait_for_timeout(200)
    t1 = int(pg.input_value('#tempo-num'))
    print('Slower        :', temps[-1], 'to', t1, '| still playing', pg.inner_text('#play-label'))
    for _ in range(10):
        pg.wait_for_timeout(1000)
        if int(pg.input_value('#tempo-num')) > t1: break
    print('  rising again:', pg.input_value('#tempo-num'))
    pg.click('#cs-mark'); pg.wait_for_timeout(200)
    print('Mark          : pressed', pg.get_attribute('#cs-mark', 'aria-pressed'), '|', pg.inner_text('#cs-mark'), '|', rec(pg, 'maj/triad'),
          '| node marked', pg.locator('.node.more[data-step="maj/triad"]').count(), '| station', pg.inner_text('.station[data-unit="maj"] .st-m'))
    pg.click('#cs-mark'); pg.wait_for_timeout(100); print('  toggle off  :', pg.get_attribute('#cs-mark', 'aria-pressed'), '|', rec(pg, 'maj/triad'))
    pg.click('#cs-mark'); pg.wait_for_timeout(100)
    pg.screenshot(path='/tmp/shots/course-practice.png')
    # a reload in the middle of practice
    tnow = pg.input_value('#tempo-num')
    pg.reload(); pg.wait_for_timeout(600)
    print('reload        : at', tnow, 'bpm before | after: step', pg.inner_text('#cs-title'), '| tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'), '| controls', pg.locator('.cs-btns button:visible').all_inner_texts())
    no_countin(pg)
    pg.click('#play'); pg.wait_for_timeout(1200)
    print('  Play        :', pg.inner_text('#play-label'), '|', pg.inner_text('#cs-status'))
    pg.click('#cs-next'); pg.wait_for_timeout(400)
    print('Move on       : brief', pg.is_visible('#brief'), pg.inner_text('#b-head'), '| playing', pg.inner_text('#play-label'), '| practice cleared', course(pg)['prac'])
    # a later Easy clears the mark
    pg.click('#b-skip'); pg.wait_for_timeout(300)
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200); pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
    open_step(pg, 'maj/triad'); pg.click('#b-start'); wait_ask(pg, 20)
    pg.click('[data-ans="easy"]'); pg.wait_for_timeout(200)
    print('Easy later    :', rec(pg, 'maj/triad'), '| node marked', pg.locator('.node.more[data-step="maj/triad"]').count())
    # Needs work: practice from the tempo just played
    pg.click('#a-alt'); wait_ask(pg, 20)
    played = pg.input_value('#tempo-num')
    pg.click('[data-ans="work"]'); pg.wait_for_timeout(500)
    print('Needs work    : played', played, '| practice from', pg.input_value('#tempo-num'), '| quarter-note base unchanged', base(pg)['quarter'], '|', pg.inner_text('#cs-status'))
    pg.click('#stop'); pg.wait_for_timeout(200)
    print('  Stop        :', pg.inner_text('#cs-status'))

    # I know this: skips at once, from the brief and from the lesson card
    pg.click('#cs-leave'); pg.wait_for_timeout(200)
    open_step(pg, 'dom/arp')
    pts = course(pg)['pts']
    pg.click('#b-skip'); pg.wait_for_timeout(400)
    d = course(pg)['done'].get('dom/arp', {})
    print('I know this   : dom/arp', {k: d.get(k) for k in ('known', 'stars', 'n')}, '| points', pts, 'to', course(pg)['pts'], '| now on', pg.inner_text('#b-head'), '| brief', pg.is_visible('#brief'), '| playing', pg.inner_text('#play-label'))
    pg.click('#b-start'); pg.wait_for_timeout(600); sid = course(pg)['cur']; pg.click('#cs-prove'); pg.wait_for_timeout(400)
    print('  while playing:', sid, 'known', course(pg)['done'].get(sid, {}).get('known'), '| now on', pg.inner_text('#b-head'), '| playing', pg.inner_text('#play-label'))

    # Test out a unit: as before, its hardest step at the two-star tempo
    pg.click('#b-start'); pg.wait_for_timeout(200); pg.click('#stop')
    pg.click('.station[data-unit="min"]'); pg.wait_for_timeout(200)
    pts = course(pg)['pts']
    pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(400)
    print('test out      :', pg.inner_text('#cs-title'), '| tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    print('  card shown  :', wait_result(pg, 20), '|', pg.inner_text('#result').replace('\n', ' / '), '| buttons', pg.locator('#result button:visible').all_inner_texts())
    done = course(pg)['done']
    print('               min steps with a star:', sum(1 for k, v in done.items() if k.startswith('min/') and v['stars'] >= 1), 'of 11 | points', pts, 'to', course(pg)['pts'])
    pg.click('#r-next'); pg.wait_for_timeout(400)
    print('  next unit   : brief', pg.is_visible('#brief'), pg.inner_text('#b-where'))
    pg.context.close()

    # ---------- a tune: the question after one time through the form (a real pass, 32 bars of Autumn Leaves)
    pg = page(b)
    pg.click('[data-place="tunes"]'); pg.wait_for_timeout(300); no_countin(pg)
    open_step(pg, 'tune-autumn-leaves/root'); to_tempo(pg, 999)
    print('tune brief    :', pg.inner_text('.b-tempo').replace('\n', ' '), '|', pg.inner_text('#b-tnote'))
    pg.click('#b-start'); pg.wait_for_timeout(300)
    marks = []
    for i in range(80):
        s = pg.inner_text('#cs-status')
        if pg.is_visible('#ask'): break
        if i % 8 == 0: marks.append(s)
        pg.wait_for_timeout(700)
    for m in marks: print('  tune pass   :', m)
    print('  question    :', wait_ask(pg, 10), '|', ask(pg), '| tempo', pg.input_value('#tempo-num'))
    pg.context.close()

    # ---------- today's set: each item one first pass, the question with a countdown, no practice inside
    saved = {'course': {'v': 2, 'place': 'new', 'goal': 5, 'done': {
        'maj/root': {'n': 3, 'bpm': 140, 'at': 1767225600000, 'stars': 2}, 'maj/3rd': {'n': 1, 'bpm': 92, 'at': 1772323200000, 'stars': 1},
        'maj/5th': {'n': 1, 'bpm': 0, 'at': 1772409600000, 'stars': 0}, 'maj/7th': {'n': 2, 'bpm': 120, 'at': 1772409600000, 'stars': 1, 'more': True}}}}
    pg = page(b, "window.__ctToday = '2026-03-03'; window.__ctPassBars = 4", saved)
    for line in pg.evaluate("window.__ctSetPlan()"): print('set picks     :', line)
    print('  marked step first:', pg.evaluate("window.__ctSetPlan()")[0].startswith('maj/7th'))
    no_countin(pg)
    b0 = base(pg)
    pg.click('#set-go'); pg.wait_for_timeout(400)
    print("set           : brief", pg.inner_text('#b-where'), '|', pg.inner_text('#b-count'), '| playing', pg.inner_text('#play-label'))
    pg.wait_for_timeout(4500)
    print('  4.5 s later :', 'brief' if pg.is_visible('#brief') else 'no brief', '| playing', pg.inner_text('#play-label'), '|', pg.inner_text('#cs-status'))
    answers = [None, 'easy', 'fast', 'work']
    for i, a in enumerate(answers):
        if i > 0:
            pg.wait_for_timeout(300)
            if pg.is_visible('#brief'): pg.click('#b-start')
        wait_ask(pg, 40)
        print('  item %d asks : %s | %s' % (i + 1, pg.inner_text('#cs-title'), ask(pg)))
        if i == 0:
            pg.screenshot(path='/tmp/shots/course-set-question.png')
            pg.wait_for_timeout(8600)
            print('  no answer   : moved on to', pg.inner_text('#b-head') if pg.is_visible('#brief') else '?', '| base unchanged', base(pg) == b0, '|', rec(pg, 'maj/7th'), '(the mark stays)')
        else:
            sid = course(pg)['cur']; k = pg.evaluate("() => document.querySelector('#line-meta').textContent")
            before = dict(base(pg)); pg.click('[data-ans="%s"]' % a); pg.wait_for_timeout(400)
            changed = {x: (before[x], base(pg)[x]) for x in before if before[x] != base(pg)[x]}
            print('  answer %-5s: base change %s | %s | next: %s' % (a, changed or 'none', rec(pg, sid), pg.inner_text('#b-head') if pg.is_visible('#brief') else ('summary' if pg.is_visible('#result') else '?')))
    wait_result(pg, 5)
    print('set summary   :', pg.inner_text('#result').replace('\n', ' / '))
    pg.screenshot(path='/tmp/shots/course-set-end.png')
    pg.click('#r-next'); pg.wait_for_timeout(300)
    print('  back        : path shown', pg.is_visible('#path'), '|', hdr(pg))
    # Play during the question in a set moves on
    pg.click('#set-go'); pg.wait_for_timeout(300); pg.click('#b-start'); wait_ask(pg, 30)
    first = pg.inner_text('#cs-title'); pg.click('#play'); pg.wait_for_timeout(400)
    print('  Play at the question: from', first, 'to', pg.inner_text('#b-head') if pg.is_visible('#brief') else '?')
    pg.click('#cs-setstop'); pg.wait_for_timeout(200)
    pg.context.close()

    # ---------- old saved progress: stars from the old format, known steps, placement, points, streak, no base tempos
    old = {'course': {'cur': None, 'done': {'maj/root': {'n': 2, 'bpm': 96, 'at': 1}, 'maj/scale': {'n': 1, 'bpm': 62, 'at': 1}, '251/arp-connect': {'n': 1, 'bpm': 100, 'at': 1}, 'tune-so-what/enclosure': {'n': 1, 'bpm': 120, 'at': 1}}}}
    pg = page(b, '', old)
    print('old progress  : doors', pg.is_visible('#doors'), '|', rec(pg, 'maj/root'), '|', rec(pg, 'maj/scale'), '|', rec(pg, '251/arp-connect'), '|', rec(pg, 'tune-so-what/enclosure'), '|', hdr(pg), '| base', base(pg))
    pg.context.close()
    v2 = {'course': {'v': 2, 'place': 'arps', 'pts': 340, 'skip': {'maj': True, 'min': True, 'dom': True, 'hdim': True}, 'streak': {'n': 3, 'last': '2026-03-02'},
                     'days': {'2026-03-02': 400}, 'goal': 5, 'cur': '251/arp', 'done': {'251/root': {'n': 1, 'bpm': 70, 'at': 1, 'stars': 1}, '251/3rd': {'n': 0, 'bpm': 0, 'at': 1, 'stars': 0, 'known': True}}},
          'tempo': 77, 'songId': 'drill-251'}
    pg = page(b, "window.__ctToday = '2026-03-03'", v2)
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200); pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(300)
    print('saved v2      :', rec(pg, '251/root'), '|', rec(pg, '251/3rd'), '| place', course(pg)['place'], '|', hdr(pg), '| base', base(pg), '| open step', pg.inner_text('#cs-title'), 'tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    pg.context.close()

    # ---------- the ring and the streak across days, with practice time sped up 120 times
    pg = page(b, "window.__ctToday = '2026-03-01'; window.__ctClock = 120")
    pg.click('[data-place="new"]'); pg.wait_for_timeout(200)
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(300); no_countin(pg)
    def play_for(ms):
        pg.click('#play'); pg.wait_for_timeout(ms); pg.click('#play'); pg.wait_for_timeout(200)
        pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
        r = hdr(pg); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
        return r
    print('day 1, 3 s    :', play_for(3000), '| toast', pg.inner_text('#toast') if pg.is_visible('#toast') else '-')
    pg.evaluate("window.__ctToday = '2026-03-02'")
    print('day 2, 3 s    :', play_for(3000))
    pg.evaluate("window.__ctToday = '2026-03-04'")
    print('day 4, 3 s    :', play_for(3000), '(missed day 3)')
    pg.context.close()

    # ---------- test mode: a star also needs 80% of the notes right
    for name, sim in [('good player', '{}'), ('bad player', '{wrongEvery: 2}')]:
        pg = page(b, 'window.__ctTestMode = true; window.__ctSim = %s; window.__ctPassBars = 4;' % sim)
        pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
        no_countin(pg)
        check(pg, '#test-on'); pg.wait_for_timeout(300); fill(pg, '#mic-latency', '0'); close(pg)
        pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(300)
        print('test mode, %s, test out: %s' % (name, pg.inner_text('#cs-status')))
        print('  card shown  :', wait_result(pg, 20), '|', pg.inner_text('#result').replace('\n', ' / '))
        pg.click('.stn.open [data-act="start"]'); pg.wait_for_timeout(300); to_tempo(pg, 999); pg.click('#b-start')
        print('  first pass at 180: question', wait_ask(pg, 25), '|', ask(pg), '|', rec(pg, course(pg)['cur']))
        pg.context.close()
    b.close()
print('ERRORS:', errors)
