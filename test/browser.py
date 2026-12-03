import _env
import sys, time
from playwright.sync_api import sync_playwright
url = _env.URL
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width':1180,'height':1500})
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(url); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(600)
    pg.screenshot(path='shot-idle.png', full_page=True)
    # connect mode, play, let it run through a few bars
    pg.click('button[data-val="connect"]'); pg.fill('#tempo-num','220'); pg.dispatch_event('#tempo-num','change')
    pg.uncheck('#countin'); pg.click('#play'); pg.wait_for_timeout(2600)
    print('now:', pg.inner_text('#now-label'), '|', pg.inner_text('#now-chord'), '|', pg.inner_text('#now-scale'), '| next', pg.inner_text('#now-next'))
    print('highlighted notes:', pg.locator('.n.on').count(), 'current bars:', pg.locator('.bar.cur').count())
    pg.screenshot(path='shot-play.png', full_page=True)
    # change settings while playing
    pg.click('button[data-val="scale"]'); pg.click('button[data-val="sixteenth"]'); pg.click('#pos-up'); pg.wait_for_timeout(700)
    pg.select_option('#key','3'); pg.wait_for_timeout(500)
    pg.select_option('#song','all-the-things'); pg.wait_for_timeout(500)
    pg.locator('.bar').nth(16).click(); pg.locator('.bar').nth(23).click(); pg.wait_for_timeout(900)
    print('loop:', pg.inner_text('#loop-info'), '| now:', pg.inner_text('#now-label'))
    pg.click('#play'); pg.wait_for_timeout(200)
    print('stopped:', pg.inner_text('#play-label'), pg.inner_text('#now-label'))
    # editor: save a custom chart, bad chart
    pg.click('#edit-toggle'); pg.click('#ed-new'); pg.fill('#ed-title','Test blues'); pg.fill('#ed-key','Bb')
    pg.fill('#ed-chart','Bb7 | Eb7 | Bb7 | Fm7 Bb7\nEb7 | Edim7 | Bb7 | Dm7b5 G7b9\nCm7 | F7 | Bb7 G7alt | Cm7 Hx'); pg.click('#ed-save')
    print('msg bad:', pg.inner_text('#ed-msg'))
    pg.fill('#ed-chart','Bb7 | Eb7 | Bb7 | Fm7 Bb7\nEb7 | Edim7 | Bb7 | Dm7b5 G7b9\nCm7 | F7 | Bb7 G7alt | Cm7 F7'); pg.click('#ed-save')
    print('msg ok:', pg.inner_text('#ed-msg'), '| song:', pg.input_value('#song'), '| bars', pg.locator('.bar').count())
    pg.reload(); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(400)
    print('after reload title:', pg.inner_text('#tune-name'), '| options', pg.locator('#song option').count())
    pg.set_viewport_size({'width':390,'height':900}); pg.wait_for_timeout(400)
    pg.screenshot(path='shot-phone.png', full_page=True)
    print('page scrolls sideways:', pg.evaluate('document.documentElement.scrollWidth > window.innerWidth'))
    b.close()
print('ERRORS:', errors)
