"""The intro page, the two ways in from it, and the first-visit pointer to Help."""
import _env
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    for name, vp, touch in [('desktop', {'width':1280,'height':800}, False), ('phone', {'width':390,'height':844}, True)]:
        ctx = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch)
        ctx.add_init_script("window.__ctNudge = true")
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
        view = lambda: pg.evaluate("document.body.dataset.view")
        vis = lambda sel: pg.locator(sel).first.is_visible()
        pg.goto(_env.HOME); pg.wait_for_timeout(500)
        c1 = pg.inner_text('#hero-chord'); lit1 = pg.evaluate("[...document.querySelectorAll('.h-dot')].findIndex(d => d.classList.contains('on'))")
        pg.wait_for_timeout(1700)
        print(name, 'first visit :', view(), '| hero', vis('.hero h2'), '| tool', vis('#desk'), '| transport', vis('#transport'), '| pointer', vis('#nudge'),
              '| dots', pg.locator('.h-dot').count(), '| line moves', lit1 != pg.evaluate("[...document.querySelectorAll('.h-dot')].findIndex(d => d.classList.contains('on'))"), '| chord', c1, '->', pg.inner_text('#hero-chord'),
              '| overflow', pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"),
              '| buttons in view', pg.evaluate("[...document.querySelectorAll('.hero-go a')].every(a => { const r = a.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44; })"))
        pg.screenshot(path=f'/tmp/shots/home-{name}.png')
        pg.click('.go-practice'); pg.wait_for_timeout(500)
        print(name, 'practice    :', view(), '| tool', vis('#desk'), '| hero', vis('.hero h2'), '| pointer', vis('#nudge'), '|', pg.inner_text('#nudge p')[:60] if vis('#nudge') else '',
              '| pointer under Help', pg.evaluate("(() => { const n = document.getElementById('nudge').getBoundingClientRect(), h = document.getElementById('open-help').getBoundingClientRect(); return n.top >= h.bottom - 2 && n.right >= h.left && n.left <= h.right; })()"))
        pg.screenshot(path=f'/tmp/shots/home-{name}-nudge.png')
        pg.click('#nudge-help'); pg.wait_for_timeout(400)
        print(name, 'open help   : pointer', vis('#nudge'), '| help sheet', vis('#sheet-help'), '| what is where:', pg.locator('.where-list dt').all_inner_texts())
        pg.click('#go-home'); pg.wait_for_timeout(400); print(name, 'intro link  :', view(), '| hash', pg.evaluate("location.hash"), '| help sheet', vis('#sheet-help'))
        pg.click('.go-course'); pg.wait_for_timeout(400); print(name, 'course      :', view(), '| path or placement', vis('#path') or vis('#doors'), '| pointer', vis('#nudge'))
        pg.goto(_env.HOME); pg.reload(); pg.wait_for_timeout(500)
        print(name, 'second visit:', view(), '| pointer', vis('#nudge'))
        ctx.close()
    b.close()
print('ERRORS:', errors)
