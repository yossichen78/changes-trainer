import _env
from playwright.sync_api import sync_playwright
errors=[]
URL=_env.URL
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width':1180,'height':1000}); pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None); pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    order = lambda: pg.evaluate("[...document.querySelectorAll('.wrap > details')].map(d => d.id.replace('-fold',''))")
    def drag(src, dst, where=0.25):
        g = pg.locator('#%s-fold > summary .grip' % src); g.scroll_into_view_if_needed(); gb = g.bounding_box()
        pg.mouse.move(gb['x']+6, gb['y']+8); pg.mouse.down()
        db = pg.locator('#%s-fold' % dst).bounding_box()
        ty = db['y'] + db['height']*where
        for k in range(1, 9): pg.mouse.move(gb['x']+6, gb['y'] + (ty-gb['y'])*k/8); pg.wait_for_timeout(15)
        pg.mouse.up(); pg.wait_for_timeout(100)
    print('start            :', order())
    opened = pg.evaluate("document.getElementById('play-fold').open")
    drag('play', 'pattern'); print('playback above pattern:', order(), '| fold state untouched', pg.evaluate("document.getElementById('play-fold').open") == opened)
    drag('tune', 'ex', 0.8);  print('tune below exercise   :', order())
    # collapse the big ones to make room, then move the line up beside the fretboard
    pg.click('#chart-fold > summary'); drag('line', 'chart', 0.2); print('line above chart      :', order())
    g = pg.locator('#stage-fold > summary .grip'); g.focus(); pg.keyboard.press('ArrowUp'); pg.keyboard.press('ArrowUp'); print('keyboard: fretboard up 2:', order(), '| tempo unchanged', pg.input_value('#tempo-num'))
    pg.screenshot(path='shot-drag.png', clip={'x':0,'y':0,'width':1180,'height':620})
    # playback folded: the header still plays
    pg.click('#play-fold > summary .fold-label'); pg.wait_for_timeout(150)
    print('playback folded       :', not pg.evaluate("document.getElementById('play-fold').open"), '|', pg.inner_text('#play-fold > summary').replace('\n',' | '))
    pg.click('#play-mini'); pg.wait_for_timeout(1800); print('mini play             :', pg.inner_text('#play-sum'), '| still folded', not pg.evaluate("document.getElementById('play-fold').open"), '|', pg.inner_text('#stage-fold .now-label'))
    pg.click('#play-mini'); pg.wait_for_timeout(150); print('mini pause            :', pg.inner_text('#play-sum'))
    pg.keyboard.press('Space'); pg.wait_for_timeout(700); st = pg.inner_text('#play-sum'); pg.keyboard.press('Escape'); print('space while folded    :', st, '->', pg.inner_text('#play-sum'))
    pg.locator('#play-fold').screenshot(path='shot-play-folded.png')
    pg.reload(); pg.wait_for_timeout(500); print('after reload          :', order(), '| playback folded', not pg.evaluate("document.getElementById('play-fold').open"), '| handles', pg.locator('.grip').count())
    pg.click('#layout-reset'); print('reset                 :', order(), '|', pg.evaluate("Object.fromEntries([...document.querySelectorAll('.wrap > details')].map(d => [d.id.replace('-fold',''), d.open]))"))
    pg.reload(); pg.wait_for_timeout(400); print('reset survives reload :', order()[:3], '...')
    pg.set_viewport_size({'width':390,'height':900}); pg.wait_for_timeout(300); print('phone sideways scroll  :', pg.evaluate('document.documentElement.scrollWidth > innerWidth'))
    pg.screenshot(path='shot-drag-phone.png', clip={'x':0,'y':0,'width':390,'height':520})
    b.close()
print('ERRORS:', errors)
