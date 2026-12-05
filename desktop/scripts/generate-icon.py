"""
Build-time only: renders a simple placeholder app icon (dark background,
lightning-bolt glyph matching the "EzMatch Engine" branding already used in
extension/content.js's console logs) to a PNG, then converts it to a
multi-resolution .ico for electron-builder.

Uses Python's Playwright (a real, already-installed backend dependency) to
rasterize a tiny HTML file, rather than adding a separate npm Playwright
dependency to desktop/ just for this one-off build step.
"""
import os
import struct
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD_DIR = os.path.join(os.path.dirname(HERE), "build")
os.makedirs(BUILD_DIR, exist_ok=True)

def icon_html(size):
    # font-size scales with the viewport itself (vmin units), so this
    # renders correctly at any requested resolution rather than shrinking a
    # single large render -- each embedded .ico entry must genuinely match
    # its declared dimensions for Windows to display it correctly at that
    # size (taskbar, Start Menu tiles, etc.).
    return f"""
<!doctype html><html><head><style>
  html, body {{ margin: 0; padding: 0; overflow: hidden; }}
  body {{
    width: {size}px; height: {size}px;
    background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
    display: flex; align-items: center; justify-content: center;
  }}
  .bolt {{ font-size: 62vmin; line-height: 1; }}
</style></head><body><div class="bolt">⚡</div></body></html>
"""


def render_png_at(page, size, out_path):
    html_path = os.path.join(BUILD_DIR, f"_icon_source_{size}.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(icon_html(size))
    page.set_viewport_size({"width": size, "height": size})
    page.goto(f"file:///{html_path}")
    page.screenshot(path=out_path)
    os.remove(html_path)


def png_to_ico(png_paths_by_size, ico_path):
    # Minimal, dependency-free PNG->ICO packer: the modern .ico format
    # allows embedding full PNG data per directory entry (no need to decode
    # raw pixels ourselves), as long as each entry's declared width/height
    # matches the embedded PNG's actual dimensions.
    sizes = sorted(png_paths_by_size.keys())
    pngs = {s: open(png_paths_by_size[s], "rb").read() for s in sizes}

    n = len(sizes)
    header = struct.pack("<HHH", 0, 1, n)
    entries = b""
    offset = 6 + 16 * n
    for size in sizes:
        w = size if size < 256 else 0
        h = size if size < 256 else 0
        data = pngs[size]
        entries += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(data), offset)
        offset += len(data)

    with open(ico_path, "wb") as f:
        f.write(header)
        f.write(entries)
        for size in sizes:
            f.write(pngs[size])


if __name__ == "__main__":
    sizes = (16, 32, 48, 64, 128, 256)
    png_paths = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        for size in sizes:
            out_path = os.path.join(BUILD_DIR, f"icon_{size}.png")
            render_png_at(page, size, out_path)
            png_paths[size] = out_path
        browser.close()

    # Keep the largest as icon.png (used elsewhere, e.g. Linux/macOS or as
    # a generic source image) and pack all sizes into icon.ico.
    os.replace(png_paths[256], os.path.join(BUILD_DIR, "icon.png"))
    png_paths[256] = os.path.join(BUILD_DIR, "icon.png")

    ico_path = os.path.join(BUILD_DIR, "icon.ico")
    png_to_ico(png_paths, ico_path)

    for size, path in png_paths.items():
        if size != 256:
            os.remove(path)

    print(f"Wrote {os.path.join(BUILD_DIR, 'icon.png')} and {ico_path}")
