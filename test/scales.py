"""Scales chosen per chord, the dominant rule, and lead-in notes, in a real browser."""
import _env
from _env import pick, select, check, fill, click, close, checked
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width':1180,'height':1300})
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(_env.URL); pg.wait_for_timeout(500); check(pg, '#countin', False); close(pg)
    tpl = lambda: pg.evaluate("document.querySelector('#tpl-select option:checked').textContent")
    chip = lambda bar, i=0: pg.locator('.bar').nth(bar).locator('.sc-t').nth(i).inner_text()
    seg_off = lambda key: pg.evaluate("k => [...document.querySelectorAll('.seg[data-key=\"' + k + '\"] button')].every(b => b.disabled)", key)
    print('arpeggios           : chips shown', pg.locator('.scs:visible').count(), '| rule off', seg_off('domRule'), '| lead-in off', seg_off('approach'))
    pick(pg, 'material', 'scale')
    print('scales              : chips shown', pg.locator('.scs:visible').count(), '| rule off', seg_off('domRule'), '| lead-in off', seg_off('approach'), '| F7', chip(1), '| D7', chip(5))
    pick(pg, 'domRule', 'melodic'); print('rule melodic        : F7', chip(1), '| D7', chip(5), '| Cm7', chip(0))
    pick(pg, 'domRule', 'harmonic'); print('rule harmonic       : F7', chip(1), '| D7', chip(5))
    pick(pg, 'domRule', 'melodic'); print('hint in More        :', pg.inner_text('#scale-hint')[:60]); close(pg)
    # a pick on one chord: bar 2 and its repeats keep their own; loop and playhead stay
    pg.locator('.bar').nth(4).click(); pg.locator('.bar').nth(7).click()
    sel = pg.locator('.bar').nth(5).locator('select')
    print('D7 options          :', ' / '.join(sel.locator('option').all_inner_texts()))
    sel.select_option('phrygDom')
    print('picked on D7 (bar 6):', chip(5), '| marked', pg.locator('.bar').nth(5).locator('.sc.picked').count(), '| bar 14 D7', chip(13), '| loop', pg.inner_text('#loop-info'))
    pg.locator('.bar').nth(5).locator('.bar-hit').click(); pg.wait_for_timeout(100)
    print('bar 6 parked        :', pg.inner_text('#now-scale'), '|', pg.inner_text('#now-notes'))
    # playing through a pick does not break
    fill(pg, '#tempo-num','220'); pg.click('#play'); pg.wait_for_timeout(1500)
    pg.locator('.bar').nth(4).locator('select').select_option('locrian2'); pg.wait_for_timeout(800)
    print('picked while playing:', chip(4), '| still playing', pg.inner_text('#play-label'), '| cur bars', pg.locator('.bar.cur').count())
    pg.click('#stop')
    # stored, and back to automatic
    pg.reload(); pg.wait_for_timeout(500)
    print('after reload        : D7', chip(5), '| Am7b5', chip(4), '| rule', pg.get_attribute('button[data-val="melodic"]', 'aria-checked'))
    pg.locator('.bar').nth(5).locator('select').select_option(''); print('back to automatic   : D7', chip(5), '| marked', pg.locator('.bar').nth(5).locator('.sc.picked').count())
    # an exercise carries the picks and the rule; another tune does not inherit them
    fill(pg, '#ex-name', 'scale picks', False); pg.click('#ex-save'); pg.wait_for_timeout(150); close(pg)
    pg.locator('.bar').nth(4).locator('select').select_option(''); pick(pg, 'domRule', 'chart'); close(pg)
    print('cleared             : Am7b5', chip(4), '| F7', chip(1))
    select(pg, '#song', 'blue-bossa'); pg.wait_for_timeout(150); print('other tune          : marked', pg.locator('.sc.picked').count())
    select(pg, '#ex-select', label='scale picks')
    pg.wait_for_timeout(250); close(pg)
    print('exercise loaded     :', pg.inner_text('#tune-name'), '| Am7b5', chip(4), '| F7', chip(1), '| marked', pg.locator('.sc.picked').count())
    # lead-in notes
    pg.click('#loop-clear') if pg.is_visible('#loop-clear') else None
    pick(pg, 'material', 'arp'); pick(pg, 'approach', 'below'); close(pg); pg.wait_for_timeout(150)
    fr = lambda: ' '.join(pg.evaluate("[...document.querySelectorAll('#tab .n')].filter(g => +g.dataset.b === 0).map(g => (g.classList.contains('ap') ? '(' + g.textContent + ')' : g.textContent))"))
    print('half step below     :', fr(), '|', pg.inner_text('#line-meta'), '| template:', tpl())
    pick(pg, 'approach', 'enclosure'); pick(pg, 'subdiv', 'triplet'); pg.wait_for_timeout(150)
    print('enclosure, triplets :', fr(), '| chips shown', pg.locator('.scs:visible').count(), '| template:', tpl(), '| chips:', ' / '.join(pg.locator('#pattern-row .chip:visible').all_inner_texts()))
    pick(pg, 'mode', 'connect'); fill(pg, '#tempo-num','240')
    pg.locator('.bar').nth(0).click(); pg.locator('.bar').nth(1).click(); pg.click('#play'); pg.wait_for_timeout(5200)
    print('connected, 2nd round:', pg.inner_text('#line-meta'), '| notes on', pg.locator('#tab .n.on').count())
    pg.click('#stop')
    select(pg, '#tpl-select', 'tp_s10'); pg.wait_for_timeout(100)
    print('starter template    :', tpl(), '|', fr())
    b.close()
print('ERRORS:', errors)
