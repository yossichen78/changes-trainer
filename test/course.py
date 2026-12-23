"""The course: its shape (eleven modules, every step opens and plays in the right frets and key), the doors, the brief's
tempo, the first pass, the question and its three answers, "Again, faster", the slower-tempo stepper, practice (steady,
Slower, Move on, the mark), self-checked tempo stars, steps that set the position or the key, today's set (the question
timing out, and each answer), progress from before the course was rebuilt starting over, a reload in the middle of
practice, "I know this", test out, Reset progress, the ring and the streak, and test mode. Takes about six minutes.
The course page shows the path or a lesson, never both: to_path() goes back to the path."""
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
    ctx.add_init_script('window.__ctNoDemo = true;')  # the module demos have their own test, demo.py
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


def to_path(pg):
    """Back to the path from a lesson, the brief or the question: Course in the top bar."""
    if not pg.is_visible('#path'):
        pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(250)
    if not pg.is_visible('#path'): errors.append('the path did not come back')


def open_step(pg, sid):
    to_path(pg)
    unit = sid.split('/')[0]
    pg.evaluate("for (let i = 0; i < 14; i++) { const x = document.querySelector('.chap-h[aria-expanded=false]'); if (!x) break; x.click(); }")  # each press redraws the path, so look again every time
    pg.wait_for_timeout(100)
    if not pg.locator('.stn.open .station[data-unit="%s"]' % unit).count():
        pg.click('.station[data-unit="%s"]' % unit); pg.wait_for_timeout(150)
    pg.click('.node[data-step="%s"]' % sid); pg.wait_for_timeout(150)
    pg.click('.d-btns [data-act="start"]'); pg.wait_for_timeout(300)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

    # ---------- the shape of the course: every step opens with notes inside its frets, in its key
    pg = page(b)
    shape = pg.evaluate("""() => { const out = { chapters: [], steps: window.__ctSteps().length, bad: [] };
      for (const id of window.__ctSteps()) { const r = window.__ctProbe(id);
        if (r.notes < r.bars || r.frets[0] < r.pos - 1 || r.frets[1] > r.pos + 5) out.bad.push([id, r.notes, r.frets, r.pos]);
        if (!r.tip || !r.listen || !r.check?.endsWith('?')) out.bad.push([id, 'missing lesson guidance']);
        if (id.startsWith('tune-') && (!r.passage || r.passage.from < 0 || r.passage.to >= r.bars || r.passage.from > r.passage.to)) out.bad.push([id, 'invalid passage']);
        if (/^(cg|pos|keys|con)-/.test(id)) (out.neck = out.neck || []).push(id + ' ' + r.key + ' pos ' + r.pos + ' frets ' + r.frets.join('-') + ' first note ' + r.first); }
      return out; }""")
    print('course shape  :', shape['steps'], 'steps | steps without notes or outside their frets:', shape['bad'])
    neck = shape['neck']
    print('  positions   :', ' | '.join(x.split(' first')[0] for x in neck if '/arp' in x and not x.startswith('con')))
    print('  connected   :', ' | '.join(x.split(' ')[0] + ' starts on ' + x.split('first note ')[1] for x in neck if x.startswith('con-')))
    print('  every key   :', ' | '.join(x.split('/')[1].split(' pos')[0] for x in neck if x.startswith('keys-251')))
    if shape['steps'] != 196 or shape['bad']: errors.append('course shape: %s' % shape['bad'])
    pg.context.close()
    pg = page(b)
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
    pg.evaluate("for (let i = 0; i < 14; i++) { const x = document.querySelector('.chap-h[aria-expanded=false]'); if (!x) break; x.click(); }"); pg.wait_for_timeout(200)
    for ch in pg.locator('.chap').all():
        print('  module      :', ch.locator('.chap-t').inner_text(), '|', ', '.join('%s' % t for t in ch.locator('.station .st-t').all_inner_texts()).replace('\n', ' '))
    print('  path shows  : star targets', pg.locator('.targets').count(), "| today's set before any step", pg.is_visible('#set-go'), '| transport', pg.is_visible('#transport'), '| lesson', pg.is_visible('#course-strip'))
    open_step(pg, 'tune-blue-bossa/arp')
    pg.get_by_role('button', name='Loop bars 9–12 in Practice').click()
    pg.wait_for_selector('body[data-view="practice"]')
    assert pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).loop") == {'from': 8, 'to': 11}
    pg.reload()
    pg.get_by_role('link', name='Lesson', exact=True).click()
    pg.wait_for_selector('#brief:not([hidden])')
    assert course(pg)['cur'] == 'tune-blue-bossa/arp' and not course(pg)['done']
    assert pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).loop") is None
    pg.context.close()

    # ---------- a step that sets the position, one that sets the key, and both given back afterwards
    pg = page(b, "window.__ctPassBars = 2")
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300); no_countin(pg)
    where = lambda: '%s, %s, %s' % (pg.inner_text('#pos-out'), pg.inner_text('#pos-frets'), pg.evaluate("document.getElementById('key-name').textContent"))
    pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200); pg.click('#pos-down'); pg.click('#pos-down'); own = where()
    pg.click('.views a[data-view="course"]'); pg.wait_for_timeout(200)
    open_step(pg, 'pos-251-p10/arp')
    print('position step :', pg.inner_text('#b-head'), '|', where(), '| brief rows', [x.replace('\n', ': ') for x in pg.locator('#b-list li').all_inner_texts()])
    open_step(pg, 'keys-m251/key-3')
    print('key step      :', pg.inner_text('#b-head'), '|', where(), '| brief rows', [x.replace('\n', ': ')[:60] for x in pg.locator('#b-list li').all_inner_texts()])
    pg.click('#b-start'); wait_ask(pg, 20); pg.click('[data-ans="easy"]'); pg.wait_for_timeout(200); pg.click('#a-main'); pg.wait_for_timeout(300)
    print('  next step   :', pg.inner_text('#b-head'), '|', where())
    open_step(pg, 'm251/arp')
    print('  position V  :', pg.inner_text('#b-head'), '|', where())
    if pg.inner_text('#pos-out') != 'Position V' or 'C minor' not in where(): errors.append('cadence did not return to position V in C minor: ' + where())
    open_step(pg, 'pos-251-p12/triad'); to_path(pg); pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
    print('  left from a position step:', where())
    if where().split(', ')[0] != own.split(', ')[0]: errors.append('position not given back on leaving')
    pg.context.close()

    # ---------- the doors seed the base tempos
    for door in ['new', 'arps', 'tunes']:
        pg = page(b)
        pg.click('[data-place="%s"]' % door); pg.wait_for_timeout(300)
        bs = base(pg)
        print('door %-6s   : base tempos half %d, quarter %d, 8ths %d, triplets %d | next up %s' % (door, bs['half'], bs['quarter'], bs['eighth'], bs['triplet'], pg.inner_text('.stn.next .st-t').replace('\n', ' ')))
        pg.click('.stn.open [data-act="start"]'); pg.wait_for_timeout(400)
        print('               first step brief:', pg.inner_text('#b-head'), '|', pg.inner_text('.b-tempo').replace('\n', ' '), '|', pg.inner_text('#b-tnote'))
        if door == 'arps':  # the last step of the major 2-5-1 moves on past the skipped half-diminished chord
            open_step(pg, '251/scale'); pg.click('#b-skip'); pg.wait_for_timeout(300)
            print('               after the last 2-5-1 step:', pg.inner_text('#b-where'), '(the skipped single chords are passed over)')
            if 'minor 2-5-1' not in pg.inner_text('#b-where'): errors.append('next step walked into a skipped unit')
        pg.context.close()

    # ---------- a new player: the brief, a real first pass on a drill, the question, each answer
    pg = page(b, "window.__ctToday = '2026-03-01'")
    pg.click('[data-place="new"]'); pg.wait_for_timeout(300)
    no_countin(pg)
    open_step(pg, 'maj/triad')
    print('brief         :', pg.inner_text('#b-head'), '|', pg.inner_text('.b-tempo').replace('\n', ' '), '| playing', pg.inner_text('#play-label'), '| buttons', pg.locator('#brief button:visible').all_inner_texts())
    pg.click('#b-up'); pg.click('#b-up'); pg.wait_for_timeout(100)
    print('  plus twice  :', pg.inner_text('#b-bpm'), 'bpm | saved quarter-note base', base(pg)['quarter'], '| transport tempo', pg.input_value('#tempo-num'))
    pg.click('#b-down'); pg.wait_for_timeout(100)
    print('  minus once  :', pg.inner_text('#b-bpm'), 'bpm | saved quarter-note base', base(pg)['quarter'])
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
    print('               ', rec(pg, 'maj/triad'), '|', hdr(pg), '| playing', pg.inner_text('#play-label'))
    b0 = base(pg)['quarter']
    pg.click('[data-ans="easy"]'); pg.wait_for_timeout(300)
    print('Easy          :', ask(pg), '| quarter-note base', b0, 'to', base(pg)['quarter'], '(at its limit)')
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
    assert not course(pg)['done'].get('maj/triad', {}).get('stars')
    pg.click('[data-ans="easy"]'); pg.wait_for_timeout(200)
    assert course(pg)['done']['maj/triad']['due'] == '2026-03-02'
    assert course(pg)['done']['maj/triad']['stars'] == 2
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
    assert pg.get_attribute('#cs-mark', 'aria-pressed') == 'true'
    assert course(pg)['done']['maj/triad']['retryBpm'] == int(pick)
    assert course(pg)['done']['maj/triad']['due'] == '2026-03-01'
    pg.wait_for_timeout(9500)
    assert pg.input_value('#tempo-num') == pick
    pg.click('#cs-slower')
    t1 = int(pg.input_value('#tempo-num'))
    assert t1 < int(pick)
    pg.click('#cs-mark')
    assert pg.get_attribute('#cs-mark', 'aria-pressed') == 'false'
    pg.click('#cs-mark')
    pg.screenshot(path='/tmp/shots/course-practice.png')
    # a reload in the middle of practice
    pg.click('#tempo-up')
    tnow = pg.input_value('#tempo-num')
    assert course(pg)['prac']['bpm'] == int(tnow)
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
    pg.click('#cs-check'); assert wait_ask(pg, 20)
    pg.click('[data-ans="work"]')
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
    to_path(pg)
    pg.click('.station[data-unit="min"]'); pg.wait_for_timeout(200)
    pts = course(pg)['pts']
    pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(400)
    print('test out      :', pg.inner_text('#cs-title'), '| tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'))
    print('  card shown  :', wait_result(pg, 20), '|', pg.inner_text('#result').replace('\n', ' / '), '| buttons', pg.locator('#result button:visible').all_inner_texts())
    assert pg.get_attribute('#result', 'data-kind') == 'confirm'
    assert all(not v['stars'] for k, v in course(pg)['done'].items() if k.startswith('min/'))
    pg.click('#r-next')
    done = course(pg)['done']
    assert all(done['min/' + sid]['stars'] for sid in ['triad', 'arp', 'scale'])
    print('               min steps with a star:', sum(1 for k, v in done.items() if k.startswith('min/') and v['stars'] >= 1), 'of', pg.evaluate("window.__ctSteps().filter((x) => x.indexOf('min/') === 0).length"), '| points', pts, 'to', course(pg)['pts'])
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
    saved = {'course': {'v': 4, 'place': 'new', 'goal': 5, 'seen': {'m1': True}, 'done': {
        'maj/triad': {'n': 3, 'bpm': 160, 'at': 1767225600000, 'stars': 3}, 'maj/arp': {'n': 1, 'bpm': 92, 'at': 1772323200000, 'stars': 1},
        'maj/scale': {'n': 1, 'bpm': 0, 'at': 1772409600000, 'stars': 0}, 'min/triad': {'n': 2, 'bpm': 120, 'at': 1772409600000, 'stars': 2, 'more': True}}}}
    pg = page(b, "window.__ctToday = '2026-03-03'; window.__ctPassBars = 4", saved)
    for line in pg.evaluate("window.__ctSetPlan()"): print('set picks     :', line)
    plan = pg.evaluate("window.__ctSetPlan()")
    assert plan[0].startswith('min/triad') and any(line.startswith('maj/triad') for line in plan)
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
            assert not course(pg)['done']['min/triad'].get('answeredOn')
            print('  no answer   : moved on to', pg.inner_text('#b-head') if pg.is_visible('#brief') else '?', '| base unchanged', base(pg) == b0, '|', rec(pg, 'min/triad'), '(the mark stays)')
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
    first = pg.inner_text('#cs-title'); pg.keyboard.press('Space'); pg.wait_for_timeout(400)
    print('  Space at the question: from', first, 'to', pg.inner_text('#b-head') if pg.is_visible('#brief') else '?', '| transport under the question or the brief', pg.is_visible('#transport'))
    pg.click('#b-back'); pg.wait_for_timeout(300)
    print('  back from a set brief: path', pg.is_visible('#path'), '|', pg.inner_text('#set-go'))
    # Reset progress: two presses, then a clean slate with the doors
    pg.click('#course-reset'); pg.wait_for_timeout(100); armed = pg.inner_text('#course-reset'); pg.click('#course-reset'); pg.wait_for_timeout(300)
    c = course(pg)
    print('Reset progress:', armed, '| doors', pg.is_visible('#doors'), '| done', len(c['done']), '| points', c['pts'], '| streak', c['streak']['n'], '| place', c['place'])
    if c['done'] or c['pts'] or not pg.is_visible('#doors'): errors.append('reset left progress behind')
    pg.context.close()

    # ---------- progress from before the course was rebuilt starts over; everything else that was saved stays
    old = {'course': {'cur': None, 'done': {'maj/triad': {'n': 2, 'bpm': 96, 'at': 1}, 'maj/scale': {'n': 1, 'bpm': 62, 'at': 1}}}, 'tempo': 77, 'songId': 'solar'}
    v2 = {'course': {'v': 3, 'place': 'arps', 'pts': 340, 'skip': {'maj': True, 'min': True, 'dom': True, 'hdim': True}, 'streak': {'n': 3, 'last': '2026-03-02'},
                     'days': {'2026-03-02': 400}, 'goal': 5, 'cur': '251/arp', 'done': {'251/triad': {'n': 1, 'bpm': 90, 'at': 1, 'stars': 1}, '251/scale': {'n': 0, 'bpm': 0, 'at': 1, 'stars': 0, 'known': True}}},
          'tempo': 77, 'songId': 'solar'}
    for name, sv in [('no version', old), ('version 3', v2)]:
        pg = page(b, "window.__ctToday = '2026-03-03'", sv)
        c = course(pg)
        pg.click('.views a[data-view="practice"]'); pg.wait_for_timeout(200)
        print('saved, %-10s: doors %s | done %d | points %d | streak %d | open step %s | kept: tune %s at %s bpm' % (name, c['place'] is None, len(c['done']), c['pts'], c['streak']['n'], c['cur'], pg.inner_text('#tune-name'), pg.input_value('#tempo-num')))
        if c['done'] or c['pts'] or c['place'] or c['cur'] or pg.input_value('#tempo-num') != '77': errors.append('old progress not cleared cleanly: ' + name)
        pg.context.close()
    v3 = json.loads(json.dumps(v2)); v3['course']['v'] = 4; v3['songId'] = 'drill-251'
    pg = page(b, "window.__ctToday = '2026-03-03'", v3)
    print('saved, version 4:', rec(pg, '251/triad'), '|', rec(pg, '251/scale'), '| place', course(pg)['place'], '|', hdr(pg), '| open step', pg.inner_text('#cs-title'), 'tempo', pg.input_value('#tempo-num'), '|', pg.inner_text('#cs-status'),
          '| lesson shown, path away', pg.is_visible('#course-strip') and not pg.is_visible('#path'))
    pg.context.close()

    for level, end in [('new', 7), ('arps', 11), ('tunes', 19)]:
        saved = {'course': {'v': 4, 'place': level, 'done': {
            'tune-autumn-leaves/root': {'more': True, 'n': 1, 'stars': 0, 'at': 0}}}}
        pg = page(b, saved=saved)
        pg.click('#set-go')
        loop = pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).loop")
        assert loop == {'from': 4, 'to': end}
        assert pg.inner_text('#b-tnote').startswith('Bars 5–' + str(end + 1))
        pg.context.close()

    for all_known in [True, False]:
        pg = page(b)
        ids = pg.evaluate('window.__ctSteps()')
        done = {sid: {'n': 0, 'known': True, 'stars': 0} for sid in ids}
        if not all_known:
            done['tune-stella-by-starlight/arp'] = {'n': 1, 'stars': 3, 'at': 1}
        saved = {'v': 4, 'place': 'tunes', 'done': done, 'skip': {'first-notes': True}}
        pg.evaluate("(course) => localStorage.setItem('changes-trainer-v1', JSON.stringify({course}))", saved)
        pg.reload()
        assert pg.is_hidden('#course-next') == all_known
        assert pg.is_hidden('#set-go') == all_known
        if not all_known:
            assert pg.evaluate('window.__ctSetPlan()')[0].startswith('tune-stella-by-starlight/arp')
            pg.click('#course-next')
            assert course(pg)['cur'] == 'tune-stella-by-starlight/arp'
        pg.context.close()

    # A second clean recall after an interval advances it once per calendar day.
    saved = {'course': {'v': 4, 'place': 'arps', 'done': {
        '251/arp': {'n': 1, 'stars': 2, 'bpm': 126, 'answeredOn': '2026-03-01',
                    'interval': 1, 'due': '2026-03-02', 'retryBpm': 120}}}}
    pg = page(b, "window.__ctPassBars = 1; window.__ctToday = '2026-03-02'", saved)
    no_countin(pg)
    for attempt in range(2):
        open_step(pg, '251/arp')
        pg.click('#b-start'); assert wait_ask(pg, 8)
        pg.click('[data-ans="easy"]')
        r = course(pg)['done']['251/arp']
        assert r['interval'] == 3 and r['due'] == '2026-03-05'
        assert not any(line.startswith('251/arp ') for line in pg.evaluate('window.__ctSetPlan()'))
        pg.reload(); pg.wait_for_timeout(200)
    pg.evaluate("window.__ctToday = '2026-03-05'")
    assert any(line.startswith('251/arp ') for line in pg.evaluate('window.__ctSetPlan()'))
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
        pg.click('.station[data-unit="maj"]'); pg.wait_for_timeout(200)
        pg.click('.stn.open [data-act="test"]'); pg.wait_for_timeout(300)
        print('test mode, %s, test out: %s' % (name, pg.inner_text('#cs-status')))
        print('  card shown  :', wait_result(pg, 20), '|', pg.inner_text('#result').replace('\n', ' / '))
        assert pg.get_attribute('#result', 'data-pass') == ('yes' if name == 'good player' else 'no')
        to_path(pg)
        pg.click('.stn.open [data-act="start"]'); pg.wait_for_timeout(300); to_tempo(pg, 999); pg.click('#b-start')
        print('  first pass at 180: question', wait_ask(pg, 25), '|', ask(pg), '|', rec(pg, course(pg)['cur']))
        pg.context.close()
    b.close()
print('ERRORS:', errors)
