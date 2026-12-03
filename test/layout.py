import _env
from playwright.sync_api import sync_playwright
URL=_env.URL
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_context(viewport={'width':1180,'height':1200}).new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    print('folds open by default:', pg.evaluate("[...document.querySelectorAll('details')].map(d => d.id + '=' + d.open)"))
    print('summaries:', pg.inner_text('#tune-fold summary').replace('\n',' | '), '||', pg.inner_text('#trainer-fold summary').replace('\n',' | '), '||', pg.inner_text('#sound-fold summary').replace('\n',' | '), '||', pg.inner_text('#ex-fold summary').replace('\n',' | '))
    sel = lambda: pg.locator('#tpl-select option:checked').inner_text()
    start = lambda: pg.locator('.seg[data-key=startTone] button[aria-checked=true]').inner_text()
    print('template at load     :', sel())
    pg.select_option('#tpl-select', label='Arpeggios up from the 3rd, 8ths'); print('picked starter       :', sel(), '| start on', start())
    pg.click('button[data-val="triplet"]'); print('after changing rhythm:', sel(), '| delete shown', pg.is_visible('#tpl-delete'))
    pg.click('#tpl-save-open'); pg.click('#tpl-save'); print('no name              :', pg.inner_text('#tpl-msg'))
    pg.fill('#tpl-name','From the 3rd, triplets'); pg.press('#tpl-name','Enter'); print('saved                :', sel(), '|', pg.inner_text('#tpl-msg'), '| delete shown', pg.is_visible('#tpl-delete'))
    # the template follows to another tune; position and tempo are left alone
    pg.click('#tune-fold summary'); pg.select_option('#song','stella-by-starlight'); pg.click('#pos-up'); pg.click('#pos-up')
    pg.select_option('#tpl-select', label='Connected scales, 8ths'); pg.select_option('#tpl-select', label='From the 3rd, triplets')
    print('on another tune      :', pg.inner_text('#tune-name'), '|', sel(), '|', pg.inner_text('#pos-out'), '|', pg.locator('.seg[data-key=subdiv] button[aria-checked=true]').inner_text(), '| start on', start())
    # a full exercise on top of it: bars 1-3
    pg.locator('.bar').nth(0).click(); pg.locator('.bar').nth(2).click()
    pg.click('#ex-fold summary'); pg.fill('#ex-name','Stella 1-3, 3rds in triplets'); pg.click('#ex-save')
    print('exercise summary     :', pg.inner_text('#ex-fold summary').replace('\n',' | '), '|', pg.inner_text('#loop-info'))
    pg.click('#trainer-fold summary'); pg.check('#trainer-on'); print('trainer summary      :', pg.inner_text('#trainer-sum'))
    pg.click('#sound-fold summary'); pg.select_option('#style', 'bossa'); pg.uncheck('#countin'); print('sound summary        :', pg.inner_text('#sound-sum'))
    pg.click('#play'); pg.wait_for_timeout(1500); print('playing              :', pg.inner_text('#trainer-sum'), '|', pg.inner_text('#now-label')); pg.click('#play')
    pg.click('#tpl-delete'); print('template deleted     :', pg.inner_text('#tpl-msg'), '| now', sel())
    pg.reload(); pg.wait_for_timeout(500)
    print('after reload         : folds', pg.evaluate("[...document.querySelectorAll('details')].map(d => d.open)"), '| ex', pg.inner_text('#ex-current'), '| tpl', sel())
    pg.screenshot(path='shot-layout.png', full_page=True)
    pg.set_viewport_size({'width':390,'height':900}); pg.wait_for_timeout(400); pg.screenshot(path='shot-layout-phone.png', clip={'x':0,'y':0,'width':390,'height':1500})
    print('sideways scroll      :', pg.evaluate('document.documentElement.scrollWidth > window.innerWidth'))
    b.close()
print('ERRORS:', errors)
