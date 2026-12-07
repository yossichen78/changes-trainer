"""Shared paths for the browser tests. Build first: python3 build.py"""
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOME = (ROOT / 'dist' / 'index.html').as_uri()  # a first visit lands on the intro page
URL = HOME + '#/practice'
WAV = str(ROOT / 'test' / 'three-notes.wav')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')


# ---- driving the page: chips open popovers, occasional controls live in sheets ----

def show(pg, sel):
    """Open the popover or sheet that holds `sel`, if it is closed."""
    pid = pg.evaluate("s => { const e = document.querySelector(s); const l = e && e.closest('[data-layer]'); return l && l.hidden ? l.id : null; }", sel)
    if pid:
        pg.locator('[data-open="%s"]:visible' % pid).first.click()
        pg.wait_for_timeout(60)


def pick(pg, key, val):
    """Choose one value of a pattern or fretboard setting through its chip."""
    sel = '.seg[data-key="%s"] button[data-val="%s"]' % (key, val)
    show(pg, sel)
    pg.click(sel)


def checked(pg, key):
    """The text of the chosen value of a setting, open or not."""
    return pg.evaluate("k => document.querySelector('.seg[data-key=\"' + k + '\"] button[aria-checked=true]').textContent", key)


def select(pg, sel, value=None, label=None):
    show(pg, sel)
    if label is not None:
        pg.select_option(sel, label=label)
    else:
        pg.select_option(sel, value)


def check(pg, sel, on=True):
    show(pg, sel)
    pg.check(sel) if on else pg.uncheck(sel)


def fill(pg, sel, value, change=True):
    show(pg, sel)
    pg.fill(sel, value)
    if change:
        pg.dispatch_event(sel, 'change')


def click(pg, sel):
    show(pg, sel)
    pg.click(sel)


def close(pg):
    """Close whatever popover or sheet is open."""
    if pg.evaluate("!![...document.querySelectorAll('[data-layer]')].find(l => !l.hidden)"):
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(60)


def begin(pg):
    """A drill opens on its brief; press its Start if it is showing."""
    pg.wait_for_timeout(150)
    if pg.locator('#brief').is_visible():
        pg.click('#b-start')
        pg.wait_for_timeout(150)
