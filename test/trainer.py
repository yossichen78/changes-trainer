import _env
from _env import check, fill, close
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width':1180,'height':900})
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(_env.URL); pg.wait_for_timeout(500)
    pg.locator('.bar').nth(0).click()          # loop bar 1
    check(pg, '#countin', False)
    for id,v in [('#trainer-from','200'),('#trainer-to','225'),('#trainer-step','10')]:
        fill(pg, id, v)
    check(pg, '#trainer-on')
    print('idle  :', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status'), '| Sound flagged', 'flag' in pg.get_attribute('#open-sound', 'class'))
    pg.click('#play'); seen=[]     # the sheet stays open: the transport works beside it
    for _ in range(12):
        pg.wait_for_timeout(450); seen.append(pg.input_value('#tempo-num'))
    print('tempos:', seen); print('status:', pg.inner_text('#trainer-status'), '| sheet still open', pg.is_visible('#sheet-sound'))
    pg.screenshot(path='shot-trainer.png')
    pg.click('#stop'); print('stopped:', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status'))
    pg.click('#play'); pg.wait_for_timeout(300); print('restart:', pg.input_value('#tempo-num')); pg.click('#stop')
    # downward ramp
    for id,v in [('#trainer-from','200'),('#trainer-to','180'),('#trainer-step','15')]:
        fill(pg, id, v)
    pg.click('#play'); pg.wait_for_timeout(3600); print('down  :', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status')); pg.click('#stop')
    check(pg, '#trainer-on', False); pg.click('#play'); pg.wait_for_timeout(2800); print('off   :', pg.input_value('#tempo-num'), '|', repr(pg.inner_text('#trainer-status')))
    b.close()
print('ERRORS:', errors)
