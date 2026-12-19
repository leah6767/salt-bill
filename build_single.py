#!/usr/bin/env python3
"""Inline salt.js, app.js and the images into index.html -> dist/salt-bill.html (one self-contained file)."""
import base64, pathlib

root = pathlib.Path(__file__).parent
html = (root / "index.html").read_text(encoding="utf-8")
for name in ("salt.js", "app.js"):
    tag = f'<script src="{name}"></script>'
    assert tag in html, tag
    html = html.replace(tag, "<script>\n" + (root / name).read_text(encoding="utf-8") + "\n</script>")
for img in sorted((root / "images").glob("*.jpg")):
    uri = "data:image/jpeg;base64," + base64.b64encode(img.read_bytes()).decode()
    html = html.replace(f'images/{img.name}', uri)
font = root / "fonts" / "archivo.woff2"
html = html.replace("url(fonts/archivo.woff2)", "url(data:font/woff2;base64," + base64.b64encode(font.read_bytes()).decode() + ")")
out = root / "dist"
out.mkdir(exist_ok=True)
(out / "salt-bill.html").write_text(html, encoding="utf-8")
print("wrote", out / "salt-bill.html", len(html), "bytes")
