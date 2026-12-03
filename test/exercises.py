import _env
from playwright.sync_api import sync_playwright
URL=_env.URL
errors=[]
def hook(pg):
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
def state(pg):
    return ' | '.join([pg.input_value('#song'), pg.input_value('#key'), pg.input_value('#tempo-num'), pg.inner_text('#pos-out'), pg.inner_text('#loop-info'),
        pg.locator('.seg[data-key=material] button[aria-checked=true]').inner_text(), pg.locator('.seg[data-key=subdiv] button[aria-checked=true]').inner_text(),
        'trainer' if pg.is_checked('#trainer-on') else 'no-trainer'])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=_env.CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    # ---------- 1. browser storage only
    ctx = b.new_context(viewport={'width':1180,'height':1100}); pg = ctx.new_page(); hook(pg)
    pg.add_init_script("Clipboard.prototype.writeText = function (t) { window.__clip = t; return window.__blockCopy ? Promise.reject(new Error('blocked')) : Promise.resolve(); };")
    pg.goto(URL); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(400)
    pg.select_option('#song','blue-bossa'); pg.select_option('#key','2'); pg.click('button[data-val="scale"]'); pg.click('button[data-val="triplet"]')
    pg.click('#pos-up'); pg.click('#pos-up'); pg.locator('.bar').nth(4).click(); pg.locator('.bar').nth(7).click()
    pg.fill('#trainer-from','70'); pg.dispatch_event('#trainer-from','change'); pg.check('#trainer-on')
    saved = state(pg); print('A saved as   :', saved)
    pg.click('#ex-save'); print('no name      :', pg.inner_text('#ex-msg'))
    pg.fill('#ex-name','Bossa bridge scales'); pg.click('#ex-save'); print('save         :', pg.inner_text('#ex-msg'))
    pg.click('#ex-copy'); pg.wait_for_timeout(200); code = pg.evaluate('window.__clip'); print('copy         :', pg.inner_text('#ex-msg')[:60], '| code len', len(code), code[:12])
    # wander off, then load it back
    pg.select_option('#song','so-what'); pg.click('button[data-val="arp"]'); pg.uncheck('#trainer-on'); pg.click('#pos-down')
    print('wandered     :', state(pg))
    pg.select_option('#ex-select', label='Bossa bridge scales'); back = state(pg); print('loaded       :', back, '| same:', back == saved, '|', pg.inner_text('#ex-msg'))
    # custom chart travels inside the exercise
    pg.click('#edit-toggle'); pg.click('#ed-new'); pg.fill('#ed-title','Teacher ii-V drill'); pg.fill('#ed-key','Bb'); pg.fill('#ed-chart','Cm7 | F7 | Bbmaj7 | %\nCm7b5 | F7b9 | Bbm6 | %'); pg.click('#ed-save')
    pg.fill('#ex-name','ii-V drill, 8ths'); pg.click('#ex-save'); pg.evaluate('window.__blockCopy = true'); pg.click('#ex-copy'); pg.wait_for_timeout(200); code2 = pg.input_value('#ex-code'); print('copy blocked :', pg.inner_text('#ex-msg')[:48], '| in box:', code2[:8], len(code2))
    pg.click('#ed-delete'); pg.click('#ex-delete'); print('after delete :', pg.inner_text('#ex-msg'), '| options', pg.locator('#ex-select option').count(), '| song', pg.input_value('#song'))
    pg.fill('#ex-code', 'here you go: ' + code2 + ' enjoy'); pg.click('#ex-open'); print('open code    :', pg.inner_text('#ex-msg'), '| title', pg.inner_text('#tune-name'), '| bars', pg.locator('.bar').count())
    pg.fill('#ex-code','CT1.notreal'); pg.click('#ex-open'); print('bad code     :', pg.inner_text('#ex-msg'))
    print('where        :', pg.inner_text('#ex-where')[-40:])
    pg.reload(); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(400); print('after reload :', pg.locator('#ex-select option').count()-1, 'saved | current', pg.locator('#ex-select option:checked').inner_text())
    pg.screenshot(path='shot-ex.png', clip={'x':0,'y':0,'width':1180,'height':330})
    # ---------- 2. a fresh browser (a student) opens the first code
    ctx2 = b.new_context(viewport={'width':1180,'height':900}); st = ctx2.new_page(); hook(st)
    st.goto(URL); st.wait_for_timeout(250); st.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); st.wait_for_timeout(300); st.fill('#ex-code', code); st.press('#ex-code','Enter')
    got = state(st); print('student got  :', got, '| same:', got == saved)
    # ---------- 3. with account storage (mocked to the documented db/user shapes)
    ctx3 = b.new_context(viewport={'width':1180,'height':900}); cl = ctx3.new_page(); hook(cl)
    cl.add_init_script("""
      window.__store = JSON.parse(sessionStorage.getItem('mock') || 'null') || { ex_phone1: {kind:'exercise', v:1, name:'From my phone', updatedAt: 5, songId:'solar', tempo:132, pos:8, span:5, material:'arp', mode:'connect', subdiv:'eighth', dir:1, startTone:0, transpose:0, trainer:{on:false,from:80,to:140,step:5}}, settings: {kind:'other'} };
      const keep = () => sessionStorage.setItem('mock', JSON.stringify(window.__store));
      window.claude = { use: async (n) => n === 'db' ? { collection: (p) => ({ path: p,
          get: async () => ({ docs: Object.entries(window.__store).map(([id, b]) => ({ id, exists: true, data: () => b })) }),
          doc: (id) => ({ set: async (b) => { window.__store[id] = b; keep(); }, delete: async () => { delete window.__store[id]; keep(); } }) }) }
        : n === 'user' ? { id: async () => 'u_test' } : null };
    """)
    cl.goto(URL); cl.wait_for_timeout(250); cl.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); cl.wait_for_timeout(500)
    print('cloud list   :', [o for o in cl.locator('#ex-select option').all_inner_texts()], '|', cl.inner_text('#ex-where')[-62:])
    cl.select_option('#ex-select', label='From my phone'); print('cloud load   :', state(cl))
    cl.fill('#ex-name','Desk exercise'); cl.click('#ex-save'); cl.wait_for_timeout(200)
    print('cloud docs   :', cl.evaluate("Object.entries(window.__store).map(([k,v]) => v.name || v.kind)"))
    cl.select_option('#ex-select', label='From my phone'); cl.click('#ex-delete'); cl.wait_for_timeout(200)
    print('after delete :', cl.evaluate("Object.entries(window.__store).map(([k,v]) => v.name || v.kind)"))
    cl.reload(); cl.wait_for_timeout(250); cl.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); cl.wait_for_timeout(500); print('after reload :', cl.locator('#ex-select option').all_inner_texts())
    b.close()
print('ERRORS:', errors)
