"""The tutorial: each step outlines its zone, the card keeps clear of it, and the task turns to done when it is done."""
import _env
from _env import pick, select, check, close
from playwright.sync_api import sync_playwright
errors=[]
COVER = """(() => { const t = document.querySelector('.tour-target'); if (!t) return '-';
  const r = t.getBoundingClientRect(), c = document.getElementById('coach').getBoundingClientRect();
  return !(r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom); })()"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    for w, h in [(1180, 820), (390, 844)]:
        pg = b.new_context(viewport={'width':w,'height':h}, has_touch=w < 600, is_mobile=w < 600).new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
        pg.goto(_env.URL); pg.wait_for_timeout(400)
        print(f'--- {w}x{h}')
        def show(tag):
            print(f'{tag:11}:', pg.inner_text('#coach-n'), '|', pg.inner_text('#coach-title'), '| task:', pg.inner_text('#coach-task') or '-', '| next:', pg.inner_text('#coach-next'),
                  '| outlined:', pg.evaluate("[...document.querySelectorAll('.tour-target')].map(e => e.id).join(', ')") or '-',
                  '| covered by card:', pg.evaluate(COVER), '| over the transport:', pg.evaluate("document.getElementById('coach').getBoundingClientRect().bottom > document.getElementById('transport').getBoundingClientRect().top"))
        nxt = lambda: (pg.click('#coach-next'), pg.wait_for_timeout(700))
        print('on arrival : card hidden', pg.is_hidden('#coach'))
        pg.click('#open-help'); pg.click('#tour-open'); pg.wait_for_timeout(300); show('welcome'); print('            help sheet closed', pg.is_hidden('#sheet-help')); nxt()
        show('fretboard'); pg.click('#pos-up'); pg.wait_for_timeout(450); show(' after +'); nxt()
        show('playback'); check(pg, '#countin', False); close(pg); pg.click('#play'); pg.wait_for_timeout(1500); show(' playing'); pg.click('#play'); pg.wait_for_timeout(450); show(' paused'); nxt()
        show('tune'); select(pg, '#song', 'blue-bossa'); close(pg); pg.wait_for_timeout(450); show(' changed'); nxt()
        show('pattern'); pick(pg, 'material', 'scale'); pg.wait_for_timeout(450); show(' changed'); nxt()
        show('chart'); pg.locator('.bar').nth(2).click(); pg.wait_for_timeout(450); show(' looped'); nxt()
        show('line'); pg.click('.switch [data-line="staff"]' if w >= 1000 else '.paper-tabs [data-pane="staff"]'); pg.wait_for_timeout(450); show(' notation'); nxt()
        show('saved'); pg.click('#coach-back'); pg.wait_for_timeout(500); show('back'); nxt(); nxt()
        show('end'); pg.click('#coach-course'); pg.wait_for_timeout(400)
        print('to course  : view', pg.evaluate("document.body.dataset.view"), '| card hidden', pg.is_hidden('#coach'), '| outlines left', pg.locator('.tour-target').count(), '| Help still in the bar', pg.is_visible('#open-help'))
    b.close()
print('ERRORS:', errors)
