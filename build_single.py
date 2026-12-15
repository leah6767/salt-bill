#!/usr/bin/env python3
"""Inline salt.js and app.js into index.html -> dist/salt-bill.html (one self-contained file)."""
import pathlib

root = pathlib.Path(__file__).parent
html = (root / "index.html").read_text(encoding="utf-8")
for name in ("salt.js", "app.js"):
    tag = f'<script src="{name}"></script>'
    assert tag in html, tag
    html = html.replace(tag, "<script>\n" + (root / name).read_text(encoding="utf-8") + "\n</script>")
out = root / "dist"
out.mkdir(exist_ok=True)
(out / "salt-bill.html").write_text(html, encoding="utf-8")
print("wrote", out / "salt-bill.html", len(html), "bytes")
