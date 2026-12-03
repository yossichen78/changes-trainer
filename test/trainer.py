import _env
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width':1180,'height':900})
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(_env.URL); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(400)
    pg.uncheck('#countin'); pg.locator('.bar').nth(0).click()          # loop bar 1
    for id,v in [('#trainer-from','200'),('#trainer-to','225'),('#trainer-step','10')]:
        pg.fill(id,v); pg.dispatch_event(id,'change')
    pg.check('#trainer-on')
    print('idle  :', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status'))
    pg.click('#play'); seen=[]
    for _ in range(12):
        pg.wait_for_timeout(450); seen.append(pg.input_value('#tempo-num'))
    print('tempos:', seen); print('status:', pg.inner_text('#trainer-status'))
    pg.screenshot(path='shot-trainer.png', clip={'x':0,'y':0,'width':1180,'height':330})
    pg.click('#stop'); print('stopped:', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status'))
    pg.click('#play'); pg.wait_for_timeout(300); print('restart:', pg.input_value('#tempo-num')); pg.click('#stop')
    # downward ramp
    for id,v in [('#trainer-from','200'),('#trainer-to','180'),('#trainer-step','15')]:
        pg.fill(id,v); pg.dispatch_event(id,'change')
    pg.click('#play'); pg.wait_for_timeout(3600); print('down  :', pg.input_value('#tempo-num'), '|', pg.inner_text('#trainer-status')); pg.click('#stop')
    pg.uncheck('#trainer-on'); pg.click('#play'); pg.wait_for_timeout(2800); print('off   :', pg.input_value('#tempo-num'), '|', repr(pg.inner_text('#trainer-status')))
    b.close()
print('ERRORS:', errors)
