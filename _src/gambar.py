#!/usr/bin/env python3
"""Membuat ikon dan gambar pratinjau (og.png) PasFotoku dengan Playwright.
Jalankan dari akar repo:  python3 _src/gambar.py
"""
import os, pathlib
from playwright.sync_api import sync_playwright

AKAR = pathlib.Path(__file__).resolve().parent.parent
IMG = AKAR / "assets" / "img"
IMG.mkdir(parents=True, exist_ok=True)
import base64
FONT = "data:font/woff2;base64," + base64.b64encode((AKAR / "assets" / "fonts" / "instrument-sans.woff2").read_bytes()).decode()

LOGO = ('<svg viewBox="0 0 30 38" xmlns="http://www.w3.org/2000/svg"><rect x="7" y="0" width="23" height="30" rx="2.5" fill="#0090FF"/>'
        '<rect x="0" y="8" width="23" height="30" rx="2.5" fill="#DB1514"/><circle cx="11.5" cy="19.5" r="5" fill="#fff"/>'
        '<path d="M2.6 38c.4-5.6 4.2-9 8.9-9s8.5 3.4 8.9 9z" fill="#fff"/></svg>')

(IMG / "favicon.svg").write_text(LOGO.replace('viewBox="0 0 30 38"', 'viewBox="-4 0 38 38"'), encoding="utf-8")

BUST = ('<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">'
        '<rect x="128" y="226" width="44" height="90" rx="16" fill="#26314a"/>'
        '<path d="M24 400c4-58 46-92 126-96 80 4 122 38 126 96z" fill="#172033"/>'
        '<path d="M124 304l26 58 26-58z" fill="#fff"/>'
        '<ellipse cx="150" cy="146" rx="80" ry="106" fill="#26314a"/></svg>')

IKON = """<!doctype html><html><head><style>
html,body{margin:0;width:%(s)dpx;height:%(s)dpx;background:#E8EBEE;display:grid;place-items:center}
svg{width:%(w)dpx;height:auto}
</style></head><body>%(logo)s</body></html>"""

OG = """<!doctype html><html><head><style>
@font-face{font-family:IS;src:url(%(font)s) format('woff2');font-weight:400 700;font-stretch:75%% 100%%}
html,body{margin:0;width:1200px;height:630px;background:#E8EBEE;font-family:IS,sans-serif;color:#172033}
.w{display:grid;grid-template-columns:590px 1fr;column-gap:24px;height:100%%;padding:0 64px;box-sizing:border-box;align-items:center}
.m{display:flex;align-items:center;gap:14px;font-weight:700;font-stretch:78%%;font-size:40px;margin-bottom:34px}
.m svg{width:40px;height:50px}
h1{font-size:76px;line-height:1.0;text-wrap:balance;font-stretch:76%%;margin:0 0 24px;letter-spacing:-.01em}
p{font-size:28px;line-height:1.35;margin:0;color:#4A5566;font-stretch:96%%}
.kertas{background:#fff;border-radius:18px;padding:40px 30px;display:flex;gap:24px;justify-content:center}
.f{position:relative;width:116px;height:155px}
.f svg{position:absolute;inset:0;width:100%%;height:100%%}
.t{position:absolute;inset:-12px;background:
 linear-gradient(#8b94a1,#8b94a1) 0 12px/8px 1px no-repeat,linear-gradient(#8b94a1,#8b94a1) 12px 0/1px 8px no-repeat,
 linear-gradient(#8b94a1,#8b94a1) right 0 top 12px/8px 1px no-repeat,linear-gradient(#8b94a1,#8b94a1) right 12px top 0/1px 8px no-repeat,
 linear-gradient(#8b94a1,#8b94a1) left 0 bottom 12px/8px 1px no-repeat,linear-gradient(#8b94a1,#8b94a1) left 12px bottom 0/1px 8px no-repeat,
 linear-gradient(#8b94a1,#8b94a1) right 0 bottom 12px/8px 1px no-repeat,linear-gradient(#8b94a1,#8b94a1) right 12px bottom 0/1px 8px no-repeat}
</style></head><body><div class="w"><div>
<div class="m">%(logo)s<span>PasFotoku</span></div>
<h1>Ganti latar pas foto jadi merah, biru, atau putih</h1>
<p>Gratis, langsung di HP, dan fotomu tidak diunggah.</p>
</div><div class="kertas">
<div class="f" style="background:#DB1514">%(bust)s<span class="t"></span></div>
<div class="f" style="background:#0090FF">%(bust)s<span class="t"></span></div>
<div class="f" style="background:#FFFFFF;box-shadow:inset 0 0 0 1px #DDE1E6">%(bust)s<span class="t"></span></div>
</div></div></body></html>"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for nama, s, w in [("ikon-32.png", 32, 22), ("ikon-180.png", 180, 112), ("ikon-192.png", 192, 120), ("ikon-512.png", 512, 320), ("ikon-maskable-512.png", 512, 250)]:
        pg = b.new_page(viewport={"width": s, "height": s})
        pg.set_content(IKON % {"s": s, "w": w, "logo": LOGO})
        pg.screenshot(path=str(IMG / nama))
        pg.close()
    pg = b.new_page(viewport={"width": 1200, "height": 630})
    pg.set_content(OG % {"font": FONT, "logo": LOGO, "bust": BUST})
    pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(IMG / "og.png"))
    b.close()
print("ikon dan og.png dibuat di", IMG)
