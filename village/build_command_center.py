#!/usr/bin/env python3
"""
Compiles a 100% self-contained, zero-network playable Skybound Village Command Center
by bundling index.html (#game-wrap + scoped game CSS), game.js, all 20 binary/texture
assets in assets/, and compressed Wave 1 vs Wave 2 diff previews into:
  1) Artifact: village_command_center.html (playable directly inside Antigravity Tab 5!)
  2) Repo copy: village/command_center.html (also auto-uses live HTTP + SSE when served!)
"""
import base64
import io
import json
import os
import re
from pathlib import Path
from PIL import Image

ROOT = Path("/home/antigravity/sbang002/chibi-skybound")
TEMPLATE = ROOT / "village" / "command_center_template.html"
INDEX_HTML = ROOT / "index.html"
GAME_JS = ROOT / "game.js"
OUT_ARTIFACT = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/107fc80e-5523-4ffe-9201-1c537fa153ab/village_command_center.html")
OUT_REPO = ROOT / "village" / "command_center.html"


def extract_game_markup(index_text: str) -> str:
    m = re.search(r'(<div id="game-wrap"[^>]*>.*?</div>)\s*<script\s+src="game\.js"', index_text, re.S)
    if not m:
        raise RuntimeError("Could not locate #game-wrap block in index.html")
    return m.group(1)


def extract_scoped_game_css(index_text: str) -> str:
    m = re.search(r"<style>(.*?)</style>", index_text, re.S)
    if not m:
        return ""
    css = m.group(1)
    # Remove global html/body/* resets and 100vw/100vh sizing so Command Center layout stays untouched
    css = re.sub(r"\*,\s*\*::before,\s*\*::after\s*\{[^}]*\}", "", css)
    css = re.sub(r"html,\s*body\s*\{[^}]*\}", "", css)
    css = re.sub(r"#game-wrap\s*\{[^}]*\}", "", css)
    # Replace global #game-wrap rule with container-fit rule
    header = """
    #game-wrap {
      position: relative; width: 100%; height: 100%; overflow: hidden;
      user-select: none; -webkit-user-select: none; background: #4fa8e8;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f8fafc;
    }
    #game-wrap *, #game-wrap *::before, #game-wrap *::after { box-sizing: border-box; }
    """
    # Support either explicit GAME_THEME_START marker or .glass-pill boundary
    if "/* === GAME_THEME_START === */" in css:
        css = re.sub(r"/\*\s*Zero-dependency.*?/\* === GAME_THEME_START === \*/", "", css, flags=re.S)
    else:
        css = re.sub(r"/\*\s*Zero-dependency.*?(?=\.glass-pill\s*\{)", "", css, flags=re.S)
    return f"<style>\n{header}\n{css}\n</style>"


WEB_THEME_STYLE = """<style>
  :root {
    --background: #0b1120;
    --content: #0f172a;
    --card: #111827;
    --sidebar: #0f172a;
    --border: #334155;
    --card-border: #334155;
    --foreground: #f1f5f9;
    --muted-foreground: #94a3b8;
    --placeholder: #64748b;
    --primary: #3b82f6;
    --primary-foreground: #ffffff;
    --secondary: #1e293b;
    --secondary-foreground: #f1f5f9;
    --accent: #38bdf8;
    --link: #60a5fa;
    --success: #10b981;
    --warning: #f59e0b;
    --error: #ef4444;
    --chart-1: #3b82f6;
    --chart-2: #8b5cf6;
    --chart-3: #10b981;
    --chart-4: #f59e0b;
  }
  @media (prefers-color-scheme: light) {
    :root {
      --background: #f8fafc;
      --content: #ffffff;
      --card: #ffffff;
      --sidebar: #f1f5f9;
      --border: #cbd5e1;
      --card-border: #cbd5e1;
      --foreground: #0f172a;
      --muted-foreground: #475569;
      --placeholder: #94a3b8;
      --primary: #2563eb;
      --primary-foreground: #ffffff;
      --secondary: #e2e8f0;
      --secondary-foreground: #0f172a;
      --accent: #0284c7;
      --link: #2563eb;
      --success: #059669;
      --warning: #d97706;
      --error: #dc2626;
      --chart-1: #2563eb;
      --chart-2: #7c3aed;
      --chart-3: #059669;
      --chart-4: #d97706;
    }
  }
  body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 14px; }
</style>"""


def pack_game_assets() -> dict:
    assets = {}
    asset_files = [
        "assets/meta.json",
        "assets/world/world_meta.json",
        "assets/boy.bin.gz",
        "assets/boy_anims.json.gz",
        "assets/boy.webp",
        "assets/girl.bin.gz",
        "assets/girl_anims.json.gz",
        "assets/girl.webp",
    ]
    world_dir = ROOT / "assets" / "world"
    for p in sorted(world_dir.glob("*.bin.gz")):
        asset_files.append(f"assets/world/{p.name}")

    for rel in asset_files:
        full = ROOT / rel
        if not full.is_file():
            raise FileNotFoundError(f"Missing required game asset: {full}")
        if rel.endswith(".json"):
            assets[rel] = json.loads(full.read_text(encoding="utf-8"))
        else:
            assets[rel] = base64.b64encode(full.read_bytes()).decode("ascii")
    return assets


def pack_diff_screenshots() -> dict:
    shots = {}
    w1_dir = ROOT / "village" / "pods" / "pod2_qa" / "screenshots_wave1"
    w2_dir = ROOT / "village" / "pods" / "pod2_qa" / "screenshots_wave2"
    for name in ["desktop_gameplay.png", "2p_split.png", "mobile_gameplay.png", "desktop_title.png"]:
        p1, p2 = w1_dir / name, w2_dir / name
        if not (p1.is_file() and p2.is_file()):
            continue
        pair = {}
        for k, path in [("before", p1), ("after", p2)]:
            im = Image.open(path).convert("RGB")
            im.thumbnail((560, 560))
            buf = io.BytesIO()
            im.save(buf, format="WEBP", quality=68)
            pair[k] = "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
        shots[name] = pair
    return shots


def build():
    tpl = TEMPLATE.read_text(encoding="utf-8")
    idx_txt = INDEX_HTML.read_text(encoding="utf-8")
    game_js = GAME_JS.read_text(encoding="utf-8").replace("</script>", "<\\/script>")

    game_html = extract_game_markup(idx_txt)
    game_css = extract_scoped_game_css(idx_txt)
    assets_map = pack_game_assets()
    diff_map = pack_diff_screenshots()

    bundle_script = (
        "<script>\n"
        "window.__EMBEDDED_ASSETS__ = " + json.dumps(assets_map, separators=(",", ":")) + ";\n"
        "window.__EMBEDDED_DIFF_SHOTS__ = " + json.dumps(diff_map, separators=(",", ":")) + ";\n"
        "</script>\n"
        "<script>\n" + game_js + "\n</script>"
    )

    # 1) Self-contained Antigravity standalone artifact (NO :root overrides; plays WebGL2 natively offline)
    out_artifact = tpl
    out_artifact = out_artifact.replace("<!-- __EMBEDDED_GAME_STYLE__ -->", game_css, 1)
    out_artifact = out_artifact.replace("<!-- __EMBEDDED_GAME_HTML__ -->", game_html, 1)
    out_artifact = out_artifact.replace("<!-- __EMBEDDED_GAME_BUNDLE__ -->", bundle_script, 1)
    OUT_ARTIFACT.write_text(out_artifact, encoding="utf-8")

    # 2) Lightweight Home-PC / GitHub Pages web version (same-origin ../index.html iframe + :root theme + CDN fallback)
    out_repo = tpl.replace(
        '<script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>',
        '<script src="https://cdn.tailwindcss.com"></script>',
        1,
    )
    out_repo = out_repo.replace("</head>", WEB_THEME_STYLE + "\n</head>", 1)
    OUT_REPO.write_text(out_repo, encoding="utf-8")

    print(
        f"Built Command Center: artifact={len(out_artifact):,} B ({len(out_artifact)/1024/1024:.2f} MB) | "
        f"web/GitHub-Pages={len(out_repo):,} B ({len(out_repo)/1024:.1f} KB)"
    )


if __name__ == "__main__":
    build()
