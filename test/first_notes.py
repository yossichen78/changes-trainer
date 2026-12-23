from playwright.sync_api import sync_playwright
from _env import CHROME, HOME, URL, check, close, select

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for width, height, touch in [(390, 844, True), (1440, 900, False)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=touch, has_touch=touch)
        page = context.new_page()
        page.add_init_script("""
          window.plucked = [];
          const start = OscillatorNode.prototype.start;
          OscillatorNode.prototype.start = function(time) {
            if (this.type === 'sawtooth') window.plucked.push(this.frequency.value);
            start.call(this, time);
          };
        """)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(HOME + '#/course')
        page.locator('[data-place="new"]').press('Space')
        assert page.locator('#path').is_visible()
        page.locator('#course-next').click()
        for title, tab in [
            ('Find the first beat', ['0', '0', '0', '0']),
            ('Move one finger', ['0', '3', '0', '3']),
            ('Hear the changes in the bass', ['0', '3', '3', '3']),
        ]:
            assert page.locator('#b-head').inner_text() == title
            assert page.locator('#tab').is_visible()
            assert page.locator('#tab .n text').all_text_contents() == tab
            assert page.locator('#pos-up').is_disabled()
            assert 'Four bars' in page.locator('#b-tnote').inner_text()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if title == 'Find the first beat':
                page.locator('.b-audition').press('Space')
                page.wait_for_function('window.plucked.length === 1')
                assert abs(page.evaluate('window.plucked[0]') - 82.41) < 0.02
                assert page.locator('#b-start').is_visible()
                assert page.locator('#play').get_attribute('aria-pressed') == 'false'
            if title != 'Hear the changes in the bass':
                page.locator('#b-skip').click()
        page.locator('#b-start').click()
        page.wait_for_function("document.querySelector('#play').getAttribute('aria-pressed') === 'true'")
        page.locator('#stop').click()
        page.locator('#cs-leave').click()
        page.reload()
        page.wait_for_selector('.stn.next')
        assert page.locator('.node.known').count() == 2
        assert not errors, errors
        context.close()

    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.add_init_script("""
      window.guideNotes = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function(time) {
        if (this.type === 'sawtooth') window.guideNotes.push(time);
        start.call(this, time);
      };
    """)
    page.goto(URL)
    select(page, '#song', 'drill-e-g')
    close(page)
    select(page, '#guide-mode', 'trade')
    check(page, '#countin', False)
    close(page)
    page.locator('#tempo-num').fill('260')
    page.locator('#tempo-num').press('Enter')
    page.locator('#play').click()
    page.wait_for_function("document.querySelector('#now-label').textContent.startsWith('Your turn')", timeout=10000)
    count = page.evaluate('window.guideNotes.length')
    assert count > 0
    page.wait_for_timeout(1000)
    assert page.evaluate('window.guideNotes.length') == count
    page.wait_for_function('window.guideNotes.length > ' + str(count), timeout=7000)
    page.locator('#stop').click()
    select(page, '#guide-mode', 'off')
    close(page)
    page.reload()
    assert page.locator('#guide-mode').input_value() == 'off'
    page.locator('#play').click()
    page.wait_for_timeout(1200)
    assert page.evaluate('window.guideNotes.length') == 0
    browser.close()
print('Starter TAB, saved progress, responsive layouts and guide audio passed.')
