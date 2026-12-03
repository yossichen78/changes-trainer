import pathlib
src = pathlib.Path(__file__).parent / "src"
html = (src / "template.html").read_text()
html = html.replace("/*__ENGINE__*/", (src / "engine.js").read_text()).replace("/*__APP__*/", (src / "app.js").read_text())
out = pathlib.Path(__file__).parent / "dist"; out.mkdir(exist_ok=True)
(out / "index.html").write_text(html)
print("built", len(html), "bytes")
