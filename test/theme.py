"""The colour switch in the Sound sheet: match the device, or always light or dark. It is saved and applied before first paint."""
import _env
from playwright.sync_api import sync_playwright
errors = []
PAPER = "getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()"
LIGHT_BG = None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox'])
    for device in ['light', 'dark']:
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}, color_scheme=device)
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.goto(_env.URL); pg.wait_for_timeout(500)
        auto = pg.evaluate(PAPER)
        if device == 'light': LIGHT_BG = auto
        pg.click('[data-open="sheet-sound"]'); pg.wait_for_timeout(300)
        seg = pg.locator('.seg[data-key="theme"]')
        on = lambda: seg.locator('button[aria-checked="true"]').inner_text()
        print(device, 'device | start   :', on(), '| paper', auto, '| buttons', seg.locator('button').all_inner_texts())
        if on() != 'Match my device': errors.append('default is not auto')
        seen = {}
        for val in ['dark', 'light', 'auto']:
            seg.locator('button[data-val="%s"]' % val).click(); pg.wait_for_timeout(150)
            seen[val] = pg.evaluate(PAPER)
            saved = pg.evaluate("JSON.parse(localStorage.getItem('changes-trainer-v1')).theme")
            print(device, 'device | pick', val.ljust(5), ':', on(), '| paper', seen[val], '| data-theme', pg.evaluate("document.documentElement.dataset.theme || null"), '| saved', saved)
            if saved != val: errors.append('%s not saved' % val)
        if seen['dark'] == seen['light']: errors.append('light and dark look the same')
        if seen['auto'] != auto: errors.append('auto does not follow the device')
        if seen['light'] != LIGHT_BG: errors.append('light is not the light paper on a %s device' % device)
        # the choice opposite to the device survives a reload and is there before app.js runs
        other = 'light' if device == 'dark' else 'dark'
        seg.locator('button[data-val="%s"]' % other).click(); pg.wait_for_timeout(150)
        pg.add_init_script("document.addEventListener('readystatechange', () => { if (!window.__early) window.__early = document.documentElement.dataset.theme || 'none'; })")
        pg.reload(); pg.wait_for_timeout(500)
        print(device, 'device | reload    : paper', pg.evaluate(PAPER), '| theme while the page was still loading:', pg.evaluate('window.__early'))
        if pg.evaluate(PAPER) != seen[other] or pg.evaluate('window.__early') != other: errors.append('choice lost on reload')
        for view in ['#/', '#/course']:
            pg.goto(_env.HOME + view); pg.wait_for_timeout(400)
            if pg.evaluate(PAPER) != seen[other]: errors.append('choice not applied on ' + view)
        pg.screenshot(path='/tmp/shots/theme-%s-device-forced-%s.png' % (device, other))
        ctx.close()
    b.close()
print('ERRORS:', errors)
