"""The warm-up: the tutorial as six quests on the Practice page. Each turns to done and gives points, in any order;
the card keeps clear of what it points at; Help's "Take the tour" and the course's first station both open it."""
import _env
from _env import pick, select, check, close
from playwright.sync_api import sync_playwright
errors = []
COVER = """(() => { const t = document.querySelector('.tour-target'); if (!t) return '-';
  const r = t.getBoundingClientRect(), c = document.getElementById('coach').getBoundingClientRect();
  return !(r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom); })()"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for w, h in [(1180, 820), (390, 844)]:
        pg = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 600, is_mobile=w < 600).new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.goto(_env.URL); pg.wait_for_timeout(400)
        print(f'--- {w}x{h}')
        pts = lambda: pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).course.pts")
        def show(tag):
            print(f'{tag:12}:', pg.inner_text('#coach-n'), '|', pg.inner_text('#coach-title'), '| done mark:', pg.inner_text('#coach-task') or '-',
                  '| stars lit', pg.locator('#coach-pips .star.on').count(), '| points', pts(),
                  '| outlined:', pg.evaluate("[...document.querySelectorAll('.tour-target')].map(e => e.id).join(', ')") or '-',
                  '| covered by card:', pg.evaluate(COVER), '| over the transport:', pg.evaluate("document.getElementById('coach').getBoundingClientRect().bottom > document.getElementById('transport').getBoundingClientRect().top"))
        print('on arrival  : card hidden', pg.is_hidden('#coach'))
        pg.click('#open-help'); print('help        :', pg.inner_text('#tour-open'), '|', pg.inner_text('#sheet-help .sec .hint'))
        pg.click('#tour-open'); pg.wait_for_timeout(300); show('opened'); print('             help sheet closed', pg.is_hidden('#sheet-help'))
        pg.click('#pos-up'); pg.wait_for_timeout(450); show(' position')
        check(pg, '#countin', False); close(pg); pg.click('#play'); pg.wait_for_timeout(1500); pg.click('#play'); pg.wait_for_timeout(450); show(' play/pause')
        # out of order: the line view before the tune, then the rest
        pg.click('.switch [data-line="staff"]' if w >= 1000 else '.paper-tabs [data-pane="staff"]'); pg.wait_for_timeout(450); show(' notation')
        pg.click('#coach-next'); pg.wait_for_timeout(300); show(' another')
        select(pg, '#song', 'blue-bossa'); close(pg); pg.wait_for_timeout(450); show(' tune')
        pick(pg, 'material', 'scale'); pg.wait_for_timeout(450); show(' pattern')
        if w < 1000: pg.click('.paper-tabs [data-pane="chart"]'); pg.wait_for_timeout(100)
        pg.locator('.bar').nth(2).click(); pg.wait_for_timeout(450); show(' loop')
        print('all done    : buttons', pg.locator('.coach-btns button:visible').all_inner_texts())
        pg.click('#coach-course'); pg.wait_for_timeout(400)
        print('to course   : view', pg.evaluate("document.body.dataset.view"), '| card hidden', pg.is_hidden('#coach'), '| outlines left', pg.locator('.tour-target').count(),
              '| warm-up station:', pg.inner_text('.station.warm').replace('\n', ' ') if pg.is_visible('.station.warm') else '(placement first: ' + str(pg.is_visible('#doors')) + ')')
        pg.click('#door-warm') if pg.is_visible('#door-warm') else pg.click('.station.warm'); pg.wait_for_timeout(400)
        print('reopened    : view', pg.evaluate("document.body.dataset.view"), '|', pg.inner_text('#coach-n'), '|', pg.inner_text('#coach-title'))
        pg.click('#coach-x'); pg.wait_for_timeout(200)
        pg.reload(); pg.wait_for_timeout(400)
        print('reload      : quests kept', pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('changes-trainer-v1')).course.warm).length"), '| points', pts(), '| card hidden', pg.is_hidden('#coach'))
        pg.context.close()
    b.close()
print('ERRORS:', errors)
