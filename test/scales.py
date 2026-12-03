"""Scales chosen per chord, the dominant rule, and lead-in notes, in a real browser."""
import _env
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width':1180,'height':1300})
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    opened = "document.querySelectorAll('details').forEach(d => d.open = true)"
    pg.goto(_env.URL); pg.wait_for_timeout(400); pg.evaluate(opened); pg.uncheck('#countin')
    chip = lambda bar, i=0: pg.locator('.bar').nth(bar).locator('.sc-t').nth(i).inner_text()
    seg_off = lambda key: pg.evaluate("k => [...document.querySelectorAll('.seg[data-key=\"' + k + '\"] button')].every(b => b.disabled)", key)
    print('arpeggios           : chips shown', pg.locator('.scs:visible').count(), '| rule off', seg_off('domRule'), '| lead-in off', seg_off('approach'))
    pg.click('button[data-val="scale"]')
    print('scales              : chips shown', pg.locator('.scs:visible').count(), '| rule off', seg_off('domRule'), '| lead-in off', seg_off('approach'), '| F7', chip(1), '| D7', chip(5))
    pg.click('button[data-val="melodic"]'); print('rule melodic        : F7', chip(1), '| D7', chip(5), '| Cm7', chip(0))
    pg.click('button[data-val="harmonic"]'); print('rule harmonic       : F7', chip(1), '| D7', chip(5))
    pg.click('button[data-val="melodic"]')
    # a pick on one chord: bar 2 and its repeats keep their own; loop and playhead stay
    pg.locator('.bar').nth(4).click(); pg.locator('.bar').nth(7).click()
    sel = pg.locator('.bar').nth(5).locator('select')
    print('D7 options          :', ' / '.join(sel.locator('option').all_inner_texts()))
    sel.select_option('phrygDom')
    print('picked on D7 (bar 6):', chip(5), '| marked', pg.locator('.bar').nth(5).locator('.sc.picked').count(), '| bar 14 D7', chip(13), '| loop', pg.inner_text('#loop-info'))
    pg.locator('.bar').nth(5).locator('.bar-hit').click(); pg.wait_for_timeout(100)
    print('bar 6 parked        :', pg.inner_text('#now-scale'), '|', pg.inner_text('#now-notes'))
    # playing through a pick does not break
    pg.fill('#tempo-num','220'); pg.dispatch_event('#tempo-num','change'); pg.click('#play'); pg.wait_for_timeout(1500)
    pg.locator('.bar').nth(4).locator('select').select_option('locrian2'); pg.wait_for_timeout(800)
    print('picked while playing:', chip(4), '| still playing', pg.inner_text('#play-label'), '| cur bars', pg.locator('.bar.cur').count())
    pg.click('#stop')
    # stored, and back to automatic
    pg.reload(); pg.wait_for_timeout(400); pg.evaluate(opened)
    print('after reload        : D7', chip(5), '| Am7b5', chip(4), '| rule', pg.get_attribute('button[data-val="melodic"]', 'aria-checked'))
    pg.locator('.bar').nth(5).locator('select').select_option(''); print('back to automatic   : D7', chip(5), '| marked', pg.locator('.bar').nth(5).locator('.sc.picked').count())
    # an exercise carries the picks and the rule; another tune does not inherit them
    pg.fill('#ex-name', 'scale picks'); pg.click('#ex-save'); pg.wait_for_timeout(150)
    pg.locator('.bar').nth(4).locator('select').select_option(''); pg.click('button[data-val="chart"]')
    print('cleared             : Am7b5', chip(4), '| F7', chip(1))
    pg.select_option('#song', 'blue-bossa'); pg.wait_for_timeout(150); print('other tune          : marked', pg.locator('.sc.picked').count())
    pg.select_option('#ex-select', label='scale picks')
    pg.wait_for_timeout(250); pg.evaluate(opened)
    print('exercise loaded     :', pg.inner_text('#tune-name'), '| Am7b5', chip(4), '| F7', chip(1), '| marked', pg.locator('.sc.picked').count())
    # lead-in notes
    pg.click('#loop-clear') if pg.is_visible('#loop-clear') else None
    pg.click('button[data-val="arp"]'); pg.click('button[data-val="below"]'); pg.wait_for_timeout(150)
    fr = lambda: ' '.join(pg.evaluate("[...document.querySelectorAll('#tab .n')].filter(g => +g.dataset.b === 0).map(g => (g.classList.contains('ap') ? '(' + g.textContent + ')' : g.textContent))"))
    print('half step below     :', fr(), '|', pg.inner_text('#line-meta'), '| template:', pg.inner_text('#pattern-sum'))
    pg.click('button[data-val="enclosure"]'); pg.click('button[data-val="triplet"]'); pg.wait_for_timeout(150)
    print('enclosure, triplets :', fr(), '| chips shown', pg.locator('.scs:visible').count(), '| template:', pg.inner_text('#pattern-sum'))
    pg.click('button[data-val="connect"]'); pg.fill('#tempo-num','240'); pg.dispatch_event('#tempo-num','change')
    pg.locator('.bar').nth(0).click(); pg.locator('.bar').nth(1).click(); pg.click('#play'); pg.wait_for_timeout(5200)
    print('connected, 2nd round:', pg.inner_text('#line-meta'), '| notes on', pg.locator('#tab .n.on').count())
    pg.click('#stop')
    pg.select_option('#tpl-select', 'tp_s10'); pg.wait_for_timeout(100)
    print('starter template    :', pg.inner_text('#pattern-sum'), '|', fr())
    b.close()
print('ERRORS:', errors)
