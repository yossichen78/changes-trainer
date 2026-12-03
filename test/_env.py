"""Shared paths for the browser tests. Build first: python3 build.py"""
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'dist' / 'index.html').as_uri()
WAV = str(ROOT / 'test' / 'three-notes.wav')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
