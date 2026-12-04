"""The tutorial: each step outlines its section, and the task turns to done when it is done."""
import _env
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_context(viewport={'width':1180,'height':900}).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(_env.URL); pg.wait_for_timeout(400)
    def show(tag):
        print(f'{tag:11}:', pg.inner_text('#coach-n'), '|', pg.inner_text('#coach-title'), '| task:', pg.inner_text('#coach-task') or '-', '| next:', pg.inner_text('#coach-next'),
              '| outlined:', pg.evaluate("[...document.querySelectorAll('.tour-target')].map(e => e.id + (e.open ? '' : ' (closed)')).join(', ')") or '-',
              '| covered by card:', pg.evaluate("(() => { const t = document.querySelector('.tour-target summary'); if (!t) return '-'; const r = t.getBoundingClientRect(), c = document.getElementById('coach').getBoundingClientRect(); return !(r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom) && r.left + 200 > c.left; })()"))
    nxt = lambda: (pg.click('#coach-next'), pg.wait_for_timeout(700))
    print('on arrival : card hidden', pg.is_hidden('#coach'))
    pg.click('#tour-open'); pg.wait_for_timeout(300); show('welcome'); nxt()
    show('fretboard'); pg.click('#pos-up'); pg.wait_for_timeout(450); show(' after +'); nxt()
    show('playback'); pg.evaluate("document.getElementById('sound-fold').open = true"); pg.uncheck('#countin'); pg.click('#play'); pg.wait_for_timeout(1500); show(' playing'); pg.click('#play'); pg.wait_for_timeout(450); show(' paused'); nxt()
    show('tune'); pg.select_option('#song', 'blue-bossa'); pg.wait_for_timeout(450); show(' changed'); nxt()
    show('pattern'); pg.click('button[data-val="scale"]'); pg.wait_for_timeout(450); show(' changed'); nxt()
    show('chart'); pg.locator('.bar').nth(2).click(); pg.wait_for_timeout(450); show(' looped'); nxt()
    show('line'); nxt()
    show('exercises'); pg.click('#coach-back'); pg.wait_for_timeout(500); show('back'); nxt(); nxt()
    show('end'); pg.click('#coach-course'); pg.wait_for_timeout(400)
    print('to course  : view', pg.evaluate("document.body.dataset.view"), '| card hidden', pg.is_hidden('#coach'), '| outlines left', pg.locator('.tour-target').count(), '| tutorial button shown', pg.is_visible('#tour-open'))
    b.close()
print('ERRORS:', errors)
