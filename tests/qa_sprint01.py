#!/opt/pyenv/shims/python
"""
Pod 2 (Iron Gate — Vex & Bram) Automated Live QA Stress-Test Suite
Sprint 01 Wave 1 — Chibi Skybound Co-op

Spins up an ephemeral local HTTP server, launches headless Chromium with WebGL2
(ANGLE SwiftShader), stress-tests Desktop (1280x720) and Mobile (390x844) flows,
checks bounding-box HUD overlaps, console/network errors, RAF frame timings,
live WebGL draw-call/triangle telemetry, HUD DOM thrashing, keybinding collisions,
2P local split-screen, and Online 2P CDN resilience.

Captures visual evidence screenshots into:
  village/pods/pod2_qa/screenshots/
Outputs structured JSON gate report to stdout and:
  village/pods/pod2_qa/qa_results.json

Exits non-zero if any P0 gate fails.
"""

import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
SCREENSHOT_DIR = Path(
    os.environ.get("QA_SHOT_DIR", str(REPO_ROOT / "village" / "pods" / "pod2_qa" / "screenshots"))
)
RESULTS_JSON_PATH = Path(
    os.environ.get("QA_RESULTS_PATH", str(REPO_ROOT / "village" / "pods" / "pod2_qa" / "qa_results.json"))
)

CHROMIUM_WEBGL_ARGS = [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
    "--disable-dev-shm-usage",
]

# Read-only WebGL2 telemetry hook injected into test pages (does not alter game logic)
WEBGL_TELEMETRY_INIT_JS = """
(() => {
    window.__qaGlStats = {
        drawCalls: 0,
        triangles: 0,
        getUniformLocCalls: 0,
        getAttribLocCalls: 0,
        bufferBinds: 0,
        frameSnapshots: [],
        lastFrameReset: performance.now(),
        recording: false
    };
    const patchProto = (proto) => {
        if (!proto || proto.__qaPatched) return;
        proto.__qaPatched = true;
        const origDrawElements = proto.drawElements;
        proto.drawElements = function(mode, count, type, offset) {
            if (window.__qaGlStats.recording) {
                window.__qaGlStats.drawCalls++;
                if (mode === this.TRIANGLES) window.__qaGlStats.triangles += Math.floor(count / 3);
            }
            return origDrawElements.apply(this, arguments);
        };
        const origDrawArrays = proto.drawArrays;
        proto.drawArrays = function(mode, first, count) {
            if (window.__qaGlStats.recording) {
                window.__qaGlStats.drawCalls++;
            }
            return origDrawArrays.apply(this, arguments);
        };
        const origGetUni = proto.getUniformLocation;
        proto.getUniformLocation = function() {
            if (window.__qaGlStats.recording) window.__qaGlStats.getUniformLocCalls++;
            return origGetUni.apply(this, arguments);
        };
        const origGetAttr = proto.getAttribLocation;
        proto.getAttribLocation = function() {
            if (window.__qaGlStats.recording) window.__qaGlStats.getAttribLocCalls++;
            return origGetAttr.apply(this, arguments);
        };
        const origBindBuf = proto.bindBuffer;
        proto.bindBuffer = function() {
            if (window.__qaGlStats.recording) window.__qaGlStats.bufferBinds++;
            return origBindBuf.apply(this, arguments);
        };
    };
    if (typeof WebGL2RenderingContext !== 'undefined') patchProto(WebGL2RenderingContext.prototype);
    if (typeof WebGLRenderingContext !== 'undefined') patchProto(WebGLRenderingContext.prototype);
})();
"""


class QuietHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def start_local_server(root_dir: Path):
    handler = functools.partial(QuietHTTPRequestHandler, directory=str(root_dir))
    server = ThreadedHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def rect_intersection_area(a: dict, b: dict) -> float:
    if not a or not b:
        return 0.0
    ix = max(0.0, min(a["right"], b["right"]) - max(a["left"], b["left"]))
    iy = max(0.0, min(a["bottom"], b["bottom"]) - max(a["top"], b["top"]))
    return round(ix * iy, 2)


def collect_hud_geometry(page, selectors):
    """Returns bounding boxes + viewport clipping info for requested selectors."""
    return page.evaluate(
        """(selectors) => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const out = { viewport: { width: vw, height: vh }, elements: {} };
            for (const sel of selectors) {
                const el = document.querySelector(sel);
                if (!el) {
                    out.elements[sel] = null;
                    continue;
                }
                const st = window.getComputedStyle(el);
                const r = el.getBoundingClientRect();
                const visible = st.display !== 'none'
                    && st.visibility !== 'hidden'
                    && parseFloat(st.opacity) > 0.01
                    && r.width > 0
                    && r.height > 0;
                out.elements[sel] = {
                    visible,
                    left: Math.round(r.left * 100) / 100,
                    top: Math.round(r.top * 100) / 100,
                    right: Math.round(r.right * 100) / 100,
                    bottom: Math.round(r.bottom * 100) / 100,
                    width: Math.round(r.width * 100) / 100,
                    height: Math.round(r.height * 100) / 100,
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth,
                    clippedViewport: visible && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1),
                    text: (el.innerText || '').trim().slice(0, 140)
                };
            }
            out.docOverflowX = document.documentElement.scrollWidth > vw + 1;
            out.docOverflowY = document.documentElement.scrollHeight > vh + 1;
            return out;
        }""",
        selectors,
    )


def compute_overlaps(geom: dict, pairs):
    overlaps = []
    elems = geom["elements"]
    for a_sel, b_sel in pairs:
        a = elems.get(a_sel)
        b = elems.get(b_sel)
        if a and b and a["visible"] and b["visible"]:
            area = rect_intersection_area(a, b)
            if area > 1.0:
                ix = round(min(a["right"], b["right"]) - max(a["left"], b["left"]), 2)
                iy = round(min(a["bottom"], b["bottom"]) - max(a["top"], b["top"]), 2)
                overlaps.append({
                    "a": a_sel,
                    "b": b_sel,
                    "overlap_px": {"w": ix, "h": iy, "area": area},
                    "rect_a": {k: a[k] for k in ("left", "top", "right", "bottom")},
                    "rect_b": {k: b[k] for k in ("left", "top", "right", "bottom")},
                })
    return overlaps


def sample_raf_gl_and_dom_churn(page, duration_ms=1200):
    """Measures RAF frame timings, WebGL draw calls/triangles per frame, and #hud-top DOM mutation churn."""
    return page.evaluate(
        """(durationMs) => new Promise((resolve) => {
            const deltas = [];
            let last = performance.now();
            const start = last;
            let hudMutations = 0;
            let hudHeartsInnerHtmlResets = 0;
            const hudTop = document.getElementById('hud-top');
            const hudHearts = document.getElementById('hud-hearts');
            const obs = new MutationObserver((records) => {
                hudMutations += records.length;
                for (const rec of records) {
                    if (rec.target === hudHearts && rec.type === 'childList') {
                        hudHeartsInnerHtmlResets++;
                    }
                }
            });
            if (hudTop) {
                obs.observe(hudTop, { subtree: true, childList: true, characterData: true, attributes: true });
            }
            const s = window.__qaGlStats;
            if (s) {
                s.drawCalls = 0;
                s.triangles = 0;
                s.getUniformLocCalls = 0;
                s.getAttribLocCalls = 0;
                s.bufferBinds = 0;
                s.recording = true;
            }
            function tick(now) {
                const dt = now - last;
                last = now;
                if (dt > 0) deltas.push(dt);
                if (now - start >= durationMs) {
                    obs.disconnect();
                    if (s) s.recording = false;
                    const sorted = [...deltas].sort((a, b) => a - b);
                    const sum = deltas.reduce((acc, v) => acc + v, 0);
                    const mean = deltas.length ? sum / deltas.length : 0;
                    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
                    const max = sorted.length ? sorted[sorted.length - 1] : 0;
                    const elapsedSec = (now - start) / 1000;
                    const frames = Math.max(1, deltas.length);
                    resolve({
                        frames: deltas.length,
                        elapsed_sec: Math.round(elapsedSec * 1000) / 1000,
                        fps_est: elapsedSec > 0 ? Math.round((deltas.length / elapsedSec) * 10) / 10 : 0,
                        mean_ms: Math.round(mean * 100) / 100,
                        p95_ms: Math.round(p95 * 100) / 100,
                        max_ms: Math.round(max * 100) / 100,
                        gl_draw_calls_per_frame: s ? Math.round(s.drawCalls / frames) : null,
                        gl_triangles_per_frame: s ? Math.round(s.triangles / frames) : null,
                        gl_buffer_binds_per_frame: s ? Math.round(s.bufferBinds / frames) : null,
                        gl_uniform_loc_lookups_per_frame: s ? Math.round(s.getUniformLocCalls / frames) : null,
                        gl_attrib_loc_lookups_per_frame: s ? Math.round(s.getAttribLocCalls / frames) : null,
                        hud_mutations: hudMutations,
                        hud_mutations_per_sec: elapsedSec > 0 ? Math.round((hudMutations / elapsedSec) * 10) / 10 : 0,
                        hud_hearts_innerhtml_resets: hudHeartsInnerHtmlResets,
                        has_nan_hud: /\\bNaN\\b|\\bundefined\\b|\\bInfinity\\b/.test(document.body.innerText || '')
                    });
                    return;
                }
                requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
        })""",
        duration_ms,
    )


def check_canvas_rendered(page):
    return page.evaluate(
        """() => {
            const c = document.getElementById('glcanvas');
            if (!c || c.width === 0 || c.height === 0) return { ok: false, reason: 'zero_canvas' };
            const gl = c.getContext('webgl2') || c.getContext('webgl');
            const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
            const glErr = gl ? gl.getError() : -1;
            return {
                ok: !!gl && c.width > 0 && c.height > 0,
                isWebGL2,
                width: c.width,
                height: c.height,
                glError: glErr
            };
        }"""
    )


def wait_raf_ticks(page, n=2):
    page.evaluate(
        """(count) => new Promise((resolve) => {
            let left = count;
            function step() {
                if (--left <= 0) resolve();
                else requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        })""",
        n,
    )


def take_screenshot(page, dest_path: Path):
    t0 = time.perf_counter()
    page.screenshot(path=str(dest_path), timeout=90000, animations="disabled")
    ms = round((time.perf_counter() - t0) * 1000, 1)
    exists = dest_path.exists()
    size = dest_path.stat().st_size if exists else 0
    return {"path": str(dest_path), "exists": exists, "bytes": size, "capture_ms": ms}


def attach_listeners(page, bucket):
    def on_console(msg):
        if msg.type == "error":
            bucket["console_errors"].append(msg.text)
        elif msg.type == "warning":
            bucket["console_warnings"].append(msg.text)

    def on_pageerror(err):
        bucket["page_errors"].append(str(err))

    def on_response(resp):
        if resp.status >= 400:
            bucket["failed_requests"].append({
                "url": resp.url,
                "status": resp.status,
                "status_text": resp.status_text,
            })

    def on_requestfailed(req):
        bucket["request_failures"].append({
            "url": req.url,
            "failure": req.failure,
        })

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)
    page.on("requestfailed", on_requestfailed)


def run_qa_suite():
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    server, port = start_local_server(REPO_ROOT)
    base_url = f"http://127.0.0.1:{port}/index.html"

    report = {
        "suite": "Pod 2 Iron Gate — Sprint 01 Wave 1 Live QA",
        "url": base_url,
        "timestamp_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "gates": {},
        "desktop": {},
        "mobile": {},
        "split_2p": {},
        "online_resilience": {},
        "screenshots": {},
    }

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=CHROMIUM_WEBGL_ARGS)

            # =================================================================
            # PHASE 1: DESKTOP (1280x720) — BOOT, TITLE, FLOWS, HUD, PIP, RAF
            # =================================================================
            d_errors = {
                "console_errors": [],
                "console_warnings": [],
                "page_errors": [],
                "failed_requests": [],
                "request_failures": [],
            }
            ctx_d = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx_d.add_init_script(WEBGL_TELEMETRY_INIT_JS)
            page = ctx_d.new_page()
            attach_listeners(page, d_errors)

            t0 = time.perf_counter()
            page.goto(base_url, wait_until="domcontentloaded", timeout=25000)
            page.wait_for_function(
                "() => document.getElementById('loading-overlay')?.classList.contains('hidden')",
                timeout=25000,
            )
            load_ms = round((time.perf_counter() - t0) * 1000, 1)
            wait_raf_ticks(page, 2)

            canvas_info = check_canvas_rendered(page)

            title_geom = collect_hud_geometry(
                page,
                [
                    "#title-overlay",
                    "#title-overlay > div",
                    "#title-biomes",
                    "#btn-start-game",
                    "#btn-shuffle-puzzles",
                    "#title-mode-solo",
                    "#title-mode-2p",
                    "#title-mode-online",
                    "#title-gamemode",
                ],
            )
            title_card = title_geom["elements"].get("#title-overlay > div")
            title_clipped = bool(title_card and title_card["clippedViewport"])

            # Capture Desktop Title Screenshot
            report["screenshots"]["desktop_title"] = take_screenshot(
                page, SCREENSHOT_DIR / "desktop_title.png"
            )

            # Title screen flow tests
            flow_checks = {}
            page.click("#title-mode-2p")
            flow_checks["title_2p_active"] = "active-emerald" in (page.get_attribute("#title-mode-2p", "class") or "")
            page.click("#title-mode-solo")
            flow_checks["title_solo_active"] = "active" in (page.get_attribute("#title-mode-solo", "class") or "")

            page.click("#title-mode-online")
            page.wait_for_timeout(120)
            flow_checks["online_modal_opened"] = "hidden" not in (page.get_attribute("#online-overlay", "class") or "")
            page.click("#btn-close-online")
            page.wait_for_timeout(120)
            flow_checks["online_modal_closed"] = "hidden" in (page.get_attribute("#online-overlay", "class") or "")

            mode_before = page.inner_text("#title-gamemode").strip()
            page.click("#title-gamemode")
            mode_arcade = page.inner_text("#title-gamemode").strip()
            page.click("#title-gamemode")
            mode_cozy_back = page.inner_text("#title-gamemode").strip()
            flow_checks["gamemode_toggle"] = {
                "initial": mode_before,
                "after_first_click": mode_arcade,
                "after_second_click": mode_cozy_back,
                "ok": ("Cozy" in mode_before) and ("Arcade" in mode_arcade) and ("Cozy" in mode_cozy_back),
            }

            # Select all 4 chapters
            chapter_select_results = []
            for lv in range(4):
                sel = f'[data-title-level="{lv}"]'
                page.click(sel)
                page.wait_for_timeout(80)
                cls = page.get_attribute(sel, "class") or ""
                chapter_select_results.append({
                    "level": lv,
                    "active": "active" in cls,
                    "hud_sector": page.inner_text("#hud-sector").strip(),
                    "hud_stars": page.inner_text("#hud-stars").strip(),
                    "hud_req": page.inner_text("#hud-star-req").strip(),
                })
            flow_checks["chapters"] = chapter_select_results
            page.click('[data-title-level="0"]')
            page.wait_for_timeout(80)

            # Shuffle 360 check
            seed_before = page.inner_text("#title-puzzle-seed").strip()
            page.click("#btn-shuffle-puzzles")
            page.wait_for_timeout(100)
            seed_after = page.inner_text("#title-puzzle-seed").strip()
            flow_checks["shuffle_360"] = {
                "before": seed_before,
                "after": seed_after,
                "changed": seed_before != seed_after,
            }

            # Start Game Run
            page.click("#btn-start-game")
            wait_raf_ticks(page, 2)
            flow_checks["title_dismissed_on_start"] = "hidden" in (page.get_attribute("#title-overlay", "class") or "")

            hud_selectors = [
                "#hud-top",
                "#hud-top > div:first-child",
                "#hud-top > div:last-child",
                "#hud-drawer",
                "#coop-banner",
                "#coop-hint",
                "#controls-hint",
                "#pip-frame",
                "#critter-prompt-wrap",
            ]
            hud_overlap_pairs = [
                ("#hud-top", "#coop-banner"),
                ("#hud-top > div:first-child", "#hud-top > div:last-child"),
                ("#hud-top > div:first-child", "#coop-banner"),
                ("#hud-top > div:last-child", "#coop-banner"),
                ("#hud-drawer", "#coop-banner"),
                ("#coop-banner", "#controls-hint"),
                ("#pip-frame", "#controls-hint"),
                ("#pip-frame", "#hud-top"),
                ("#pip-frame", "#coop-banner"),
                ("#critter-prompt-wrap", "#controls-hint"),
                ("#critter-prompt-wrap", "#pip-frame"),
            ]

            desktop_hud_cozy = collect_hud_geometry(page, hud_selectors)
            desktop_overlaps_cozy = compute_overlaps(desktop_hud_cozy, hud_overlap_pairs)

            # Gameplay inputs: WASD move, Space 2x jump, F dash
            page.keyboard.down("KeyW")
            wait_raf_ticks(page, 1)
            page.keyboard.press("Space")
            wait_raf_ticks(page, 1)
            page.keyboard.press("Space")
            page.keyboard.press("KeyF")
            wait_raf_ticks(page, 1)
            page.keyboard.up("KeyW")
            ability_after_dash = page.inner_text("#hud-ability").strip()

            # Capture Desktop Gameplay Screenshot
            report["screenshots"]["desktop_gameplay"] = take_screenshot(
                page, SCREENSHOT_DIR / "desktop_gameplay.png"
            )

            # Swap to Boy (Tab) + Boy Anchor (F) -> check HUD wrapping/overlaps when Boy is ANCHORED!
            page.keyboard.press("Tab")
            wait_raf_ticks(page, 1)
            toast_swap = page.inner_text("#toast-text").strip()
            page.keyboard.press("KeyF")
            wait_raf_ticks(page, 1)
            ability_boy_anchored = page.inner_text("#hud-ability").strip()
            tether_boy_anchored = page.inner_text("#hud-tether").strip()

            desktop_hud_anchored = collect_hud_geometry(page, hud_selectors)
            desktop_overlaps_anchored = compute_overlaps(desktop_hud_anchored, hud_overlap_pairs)

            # Release anchor with F, test Rescue/Tug (G)
            page.keyboard.press("KeyF")
            page.keyboard.press("KeyG")
            wait_raf_ticks(page, 1)
            rescue_after_g = page.inner_text("#hud-rescue").strip()
            toast_after_g = page.inner_text("#toast-text").strip()

            # Test KeyE collision (camera orbit key E ALSO triggers Emote + involuntary jump!)
            page.keyboard.down("KeyE")
            wait_raf_ticks(page, 1)
            toast_after_e = page.inner_text("#toast-text").strip()
            page.keyboard.up("KeyE")
            flow_checks["key_e_conflict_observed"] = {
                "toast_on_hold_E": toast_after_e,
                "emote_triggered_while_holding_camera_key_E": (
                    "waved" in toast_after_e.lower() or "cheered" in toast_after_e.lower()
                ),
            }

            # Test PiP Partner Peek (Hold V) + measure PiP bounding box & overlaps
            page.keyboard.down("KeyV")
            wait_raf_ticks(page, 2)
            desktop_hud_pip = collect_hud_geometry(page, hud_selectors)
            desktop_overlaps_pip = compute_overlaps(desktop_hud_pip, hud_overlap_pairs)
            pip_visible_on_v = bool(
                desktop_hud_pip["elements"]["#pip-frame"]
                and desktop_hud_pip["elements"]["#pip-frame"]["visible"]
            )
            page.keyboard.up("KeyV")
            wait_raf_ticks(page, 2)
            pip_hidden_after_v = "hidden" in (page.get_attribute("#pip-frame", "class") or "")

            # Test Menu Drawer (Esc) + measure drawer overlap against #coop-banner!
            page.keyboard.press("Escape")
            page.wait_for_timeout(120)
            drawer_opened_esc = "hidden" not in (page.get_attribute("#hud-drawer", "class") or "")
            desktop_hud_drawer = collect_hud_geometry(page, hud_selectors)
            desktop_overlaps_drawer = compute_overlaps(desktop_hud_drawer, hud_overlap_pairs)
            shading_initial = page.inner_text("#btn-shading").strip()
            shading_initial_active = "active-sky" in (page.get_attribute("#btn-shading", "class") or "")

            # Capture Drawer Open Screenshot (3-section Teyvat drawer with ✦ Cel Lit active)
            report["screenshots"]["drawer_open"] = take_screenshot(
                page, SCREENSHOT_DIR / "drawer_open.png"
            )

            # Switch to Arcade Mode inside drawer + Shading toggle (L + #btn-shading click)
            page.click("#btn-gamemode")
            page.wait_for_timeout(120)
            arcade_hearts_txt = page.inner_text("#hud-hearts").strip()
            arcade_time_txt = page.inner_text("#hud-time").strip()
            page.keyboard.press("KeyL")
            shading_after_l = page.inner_text("#btn-shading").strip()
            page.keyboard.press("KeyL")
            shading_after_second_l = page.inner_text("#btn-shading").strip()
            page.click("#btn-shading")
            shading_after_click = page.inner_text("#btn-shading").strip()
            page.click("#btn-shading")
            shading_restored = page.inner_text("#btn-shading").strip()
            page.keyboard.press("Escape")
            page.wait_for_timeout(120)
            drawer_closed_esc = "hidden" in (page.get_attribute("#hud-drawer", "class") or "")

            desktop_hud_arcade = collect_hud_geometry(page, hud_selectors)
            desktop_overlaps_arcade = compute_overlaps(desktop_hud_arcade, hud_overlap_pairs)

            # Measure RAF timings, WebGL stats & HUD DOM thrashing
            perf_desktop = sample_raf_gl_and_dom_churn(page, duration_ms=1200)

            report["desktop"] = {
                "load_ms": load_ms,
                "canvas": canvas_info,
                "title_clipped": title_clipped,
                "title_card_rect": title_card,
                "flows": {
                    **flow_checks,
                    "ability_after_dash": ability_after_dash,
                    "toast_swap": toast_swap,
                    "ability_boy_anchored": ability_boy_anchored,
                    "tether_boy_anchored": tether_boy_anchored,
                    "rescue_after_g": rescue_after_g,
                    "toast_after_g": toast_after_g,
                    "pip_visible_on_v": pip_visible_on_v,
                    "pip_hidden_after_v": pip_hidden_after_v,
                    "drawer_opened_esc": drawer_opened_esc,
                    "drawer_closed_esc": drawer_closed_esc,
                    "arcade_hearts": arcade_hearts_txt,
                    "arcade_time": arcade_time_txt,
                    "shading_initial": shading_initial,
                    "shading_initial_active": shading_initial_active,
                    "shading_after_l": shading_after_l,
                    "shading_after_second_l": shading_after_second_l,
                    "shading_after_click": shading_after_click,
                    "shading_restored": shading_restored,
                },
                "hud_overlaps": {
                    "cozy": desktop_overlaps_cozy,
                    "boy_anchored": desktop_overlaps_anchored,
                    "pip_open": desktop_overlaps_pip,
                    "drawer_open": desktop_overlaps_drawer,
                    "arcade": desktop_overlaps_arcade,
                },
                "hud_rects_cozy": desktop_hud_cozy["elements"],
                "hud_rects_anchored": desktop_hud_anchored["elements"],
                "hud_rects_pip": desktop_hud_pip["elements"],
                "hud_rects_drawer": desktop_hud_drawer["elements"],
                "perf": perf_desktop,
                "errors": d_errors,
            }

            # =================================================================
            # PHASE 2: 2P LOCAL SPLIT-SCREEN (1280x720)
            # =================================================================
            page.click("#btn-hud-drawer")
            page.wait_for_timeout(100)
            page.click("#btn-coop")
            page.wait_for_timeout(100)
            page.click("#btn-hud-drawer")  # closes drawer; #btn-hud-drawer now retains DOM focus!
            wait_raf_ticks(page, 2)
            drawer_closed_before_enter = "hidden" in (page.get_attribute("#hud-drawer", "class") or "")

            split_divider_visible = "hidden" not in (page.get_attribute("#split-divider", "class") or "")
            controls_2p_text = page.inner_text("#controls-hint-text").strip()

            # Drive BOTH players simultaneously: Girl WASD + Space + F, Boy Arrows + Enter + Slash
            page.keyboard.down("KeyW")
            page.keyboard.down("ArrowUp")
            wait_raf_ticks(page, 1)
            page.keyboard.press("Space")
            page.keyboard.press("Enter")  # Boy Jump — check if missing preventDefault re-clicks focused #btn-hud-drawer!
            wait_raf_ticks(page, 1)
            drawer_reopened_by_enter = "hidden" not in (page.get_attribute("#hud-drawer", "class") or "")
            page.keyboard.press("KeyF")
            page.keyboard.press("Slash")
            wait_raf_ticks(page, 1)
            page.keyboard.up("KeyW")
            page.keyboard.up("ArrowUp")
            wait_raf_ticks(page, 1)

            hud_2p = collect_hud_geometry(page, hud_selectors)
            overlaps_2p = compute_overlaps(hud_2p, hud_overlap_pairs)
            perf_2p = sample_raf_gl_and_dom_churn(page, duration_ms=1000)

            report["screenshots"]["2p_split"] = take_screenshot(
                page, SCREENSHOT_DIR / "2p_split.png"
            )
            report["split_2p"] = {
                "split_divider_visible": split_divider_visible,
                "drawer_closed_before_enter": drawer_closed_before_enter,
                "enter_jump_retriggered_focused_menu_bug": drawer_closed_before_enter and drawer_reopened_by_enter,
                "controls_hint_2p": controls_2p_text,
                "hud_overlaps": overlaps_2p,
                "hud_rects": hud_2p["elements"],
                "perf": perf_2p,
            }
            ctx_d.close()

            # =================================================================
            # PHASE 3: MOBILE PORTRAIT (390x844, has_touch=True, is_mobile=True)
            # =================================================================
            m_errors = {
                "console_errors": [],
                "console_warnings": [],
                "page_errors": [],
                "failed_requests": [],
                "request_failures": [],
            }
            ctx_m = browser.new_context(
                viewport={"width": 390, "height": 844},
                has_touch=True,
                is_mobile=True,
                device_scale_factor=1,
            )
            ctx_m.add_init_script(WEBGL_TELEMETRY_INIT_JS)
            mpage = ctx_m.new_page()
            attach_listeners(mpage, m_errors)

            mpage.goto(base_url, wait_until="domcontentloaded", timeout=25000)
            mpage.wait_for_function(
                "() => document.getElementById('loading-overlay')?.classList.contains('hidden')",
                timeout=25000,
            )
            mpage.wait_for_timeout(300)

            m_title_geom = collect_hud_geometry(
                mpage,
                ["#title-overlay > div", "#btn-start-game", "#title-biomes"],
            )
            mpage.click("#btn-start-game")
            mpage.wait_for_timeout(350)

            m_selectors = [
                "#hud-top",
                "#hud-top > div:first-child",
                "#hud-top > div:last-child",
                "#coop-banner",
                "#coop-hint",
                "#controls-hint",
                "#pip-frame",
                "#critter-prompt-wrap",
                ".touch-zone",
                "#joy-base",
                ".touch-zone > div:last-child",
                "#touch-swap",
                "#touch-action",
                "#touch-rescue",
                "#touch-dash",
                "#touch-jump",
            ]
            m_pairs = [
                ("#hud-top", "#coop-banner"),
                ("#hud-top > div:first-child", "#hud-top > div:last-child"),
                ("#hud-top > div:first-child", "#coop-banner"),
                ("#hud-top > div:last-child", "#coop-banner"),
                ("#joy-base", ".touch-zone > div:last-child"),
                ("#joy-base", "#touch-swap"),
                ("#controls-hint", ".touch-zone"),
                ("#pip-frame", ".touch-zone"),
                ("#critter-prompt-wrap", ".touch-zone"),
            ]
            m_coarse_matched = mpage.evaluate("() => window.matchMedia('(pointer: coarse)').matches")
            m_hud = collect_hud_geometry(mpage, m_selectors)
            m_overlaps = compute_overlaps(m_hud, m_pairs)
            m_clipped = [
                {"selector": sel, "rect": info}
                for sel, info in m_hud["elements"].items()
                if info and info["visible"] and info["clippedViewport"]
            ]

            perf_mobile = sample_raf_gl_and_dom_churn(mpage, duration_ms=1000)

            report["screenshots"]["mobile_gameplay"] = take_screenshot(
                mpage, SCREENSHOT_DIR / "mobile_gameplay.png"
            )
            report["mobile"] = {
                "viewport": {"width": 390, "height": 844},
                "pointer_coarse_matched": m_coarse_matched,
                "title_card_rect": m_title_geom["elements"].get("#title-overlay > div"),
                "doc_overflow_x": m_hud["docOverflowX"],
                "hud_overlaps": m_overlaps,
                "clipped_elements": m_clipped,
                "hud_rects": m_hud["elements"],
                "perf": perf_mobile,
                "errors": m_errors,
            }
            ctx_m.close()

            # =================================================================
            # PHASE 4: ONLINE 2P RESILIENCE (4A SINGLE-CDN FAILOVER + 4B FULL CDN OUTAGE)
            # =================================================================
            # 4A: Block ONLY unpkg.com to measure whether Wave 2 multi-CDN fallback eliminates single-CDN SPOF
            o_failover_errors = {
                "console_errors": [],
                "console_warnings": [],
                "page_errors": [],
                "failed_requests": [],
                "request_failures": [],
            }
            ctx_of = browser.new_context(viewport={"width": 1280, "height": 720})
            ofpage = ctx_of.new_page()
            attach_listeners(ofpage, o_failover_errors)
            ofpage.route("https://unpkg.com/**", lambda route: route.abort("failed"))
            ofpage.goto(base_url, wait_until="domcontentloaded", timeout=25000)
            ofpage.wait_for_function(
                "() => document.getElementById('loading-overlay')?.classList.contains('hidden')",
                timeout=25000,
            )
            ofpage.click("#title-mode-online")
            ofpage.wait_for_timeout(120)
            ofpage.click("#btn-host-room")
            # Wait up to 6s for fallback CDN (jsdelivr) to load Peer global or show error
            try:
                ofpage.wait_for_function(
                    "() => !!window.Peer || (document.getElementById('online-status')?.innerText || '').includes('Error')",
                    timeout=6000,
                )
            except Exception:
                pass
            fallback_loaded_peer = bool(ofpage.evaluate("() => !!window.Peer"))
            failover_status_text = ofpage.inner_text("#online-status").strip()
            failover_script_count = ofpage.evaluate(
                "() => document.querySelectorAll('script[src*=\"peerjs\"]').length"
            )
            ctx_of.close()

            # 4B: Block ALL external PeerJS CDNs (unpkg + jsdelivr) to test full offline resilience & script leak cleanup
            o_errors = {
                "console_errors": [],
                "console_warnings": [],
                "page_errors": [],
                "failed_requests": [],
                "request_failures": [],
            }
            ctx_o = browser.new_context(viewport={"width": 1280, "height": 720})
            opage = ctx_o.new_page()
            attach_listeners(opage, o_errors)
            opage.route("https://unpkg.com/**", lambda route: route.abort("failed"))
            opage.route("https://cdn.jsdelivr.net/**", lambda route: route.abort("failed"))
            opage.goto(base_url, wait_until="domcontentloaded", timeout=25000)
            opage.wait_for_function(
                "() => document.getElementById('loading-overlay')?.classList.contains('hidden')",
                timeout=25000,
            )
            opage.click("#title-mode-online")
            opage.wait_for_timeout(120)
            opage.click("#btn-host-room")
            opage.wait_for_timeout(500)
            status_after_host_fail = opage.inner_text("#online-status").strip()
            # Retry once more to detect duplicate <script> leaks in <head>
            opage.click("#btn-host-room")
            opage.wait_for_timeout(500)
            peerjs_script_count = opage.evaluate(
                "() => document.querySelectorAll('script[src*=\"peerjs\"]').length"
            )
            opage.click("#btn-close-online")
            opage.wait_for_timeout(120)
            modal_closed_after_fail = "hidden" in (opage.get_attribute("#online-overlay", "class") or "")

            report["online_resilience"] = {
                "unpkg_blocked_fallback_loaded_peer": fallback_loaded_peer,
                "unpkg_blocked_status_text": failover_status_text,
                "unpkg_blocked_script_count": failover_script_count,
                "cdn_blocked_status_text": status_after_host_fail,
                "graceful_error_message": "PeerJS" in status_after_host_fail or "Error" in status_after_host_fail,
                "duplicate_peerjs_scripts_leaked": peerjs_script_count,
                "modal_dismissible_after_failure": modal_closed_after_fail,
                "page_errors": o_errors["page_errors"] + o_failover_errors["page_errors"],
                "single_cdn_spof": not fallback_loaded_peer,
                "local_vendor_bundled": False,
            }
            ctx_o.close()

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    # =========================================================================
    # BINARY PASS/FAIL GATE EVALUATION
    # =========================================================================
    all_local_errors = (
        report["desktop"]["errors"]["console_errors"]
        + report["desktop"]["errors"]["page_errors"]
        + report["mobile"]["errors"]["console_errors"]
        + report["mobile"]["errors"]["page_errors"]
    )
    all_local_http_failures = (
        report["desktop"]["errors"]["failed_requests"]
        + report["mobile"]["errors"]["failed_requests"]
        + report["desktop"]["errors"]["request_failures"]
        + report["mobile"]["errors"]["request_failures"]
    )

    # Gate 1: Load & Asset Gate (P0)
    g_load = (
        report["desktop"]["canvas"]["ok"]
        and report["desktop"]["canvas"]["isWebGL2"]
        and report["desktop"]["canvas"]["glError"] == 0
        and not report["desktop"]["title_clipped"]
        and len(all_local_http_failures) == 0
        and all(v["exists"] and v["bytes"] > 5000 for v in report["screenshots"].values())
    )

    # Gate 2: Zero Console Error Gate (P0)
    g_console = len(all_local_errors) == 0 and len(all_local_http_failures) == 0

    # Gate 3: Desktop HUD Layout Gate (P0)
    desk_idle_overlaps = (
        report["desktop"]["hud_overlaps"]["cozy"]
        + report["desktop"]["hud_overlaps"]["boy_anchored"]
        + report["desktop"]["hud_overlaps"]["pip_open"]
        + report["desktop"]["hud_overlaps"]["arcade"]
    )
    desk_drawer_overlaps = report["desktop"]["hud_overlaps"]["drawer_open"]
    desk_all_overlaps = desk_idle_overlaps + desk_drawer_overlaps
    g_desk_hud = len(desk_all_overlaps) == 0

    # Gate 4: Mobile HUD Layout Gate (P0)
    joy_rect = report["mobile"]["hud_rects"].get("#joy-base") or {}
    joy_squashed = bool(joy_rect.get("visible") and joy_rect.get("height", 0) > 0 and abs(joy_rect.get("width", 0) - joy_rect.get("height", 0)) > 8)
    g_mob_hud = (
        len(report["mobile"]["hud_overlaps"]) == 0
        and len(report["mobile"]["clipped_elements"]) == 0
        and not report["mobile"]["doc_overflow_x"]
        and not joy_squashed
    )

    # Gate 5: Core Co-op Loop Gate (P0)
    fl = report["desktop"]["flows"]
    g_core_loop = (
        fl["title_dismissed_on_start"]
        and fl["gamemode_toggle"]["ok"]
        and all(c["active"] for c in fl["chapters"])
        and fl["shuffle_360"]["changed"]
        and fl["pip_visible_on_v"]
        and fl["pip_hidden_after_v"]
        and fl["drawer_opened_esc"]
        and fl["drawer_closed_esc"]
        and not report["desktop"]["perf"]["has_nan_hud"]
        and report["desktop"]["perf"]["frames"] >= 2
        and not fl["key_e_conflict_observed"]["emote_triggered_while_holding_camera_key_E"]
    )

    # Gate 6: 2P Local Split Gate (P1)
    g_2p = (
        report["split_2p"]["split_divider_visible"]
        and not report["split_2p"]["enter_jump_retriggered_focused_menu_bug"]
        and len(report["split_2p"]["hud_overlaps"]) == 0
        and not report["split_2p"]["perf"]["has_nan_hud"]
        and report["split_2p"]["perf"]["frames"] >= 2
    )

    # Gate 7: Online 2P Resilience Gate (P1)
    ores = report["online_resilience"]
    g_online = (
        ores["graceful_error_message"]
        and ores["modal_dismissible_after_failure"]
        and len(ores["page_errors"]) == 0
        and ores["duplicate_peerjs_scripts_leaked"] <= 1
        and not ores["single_cdn_spof"]
    )

    report["gates"] = {
        "load_and_asset_gate": {"priority": "P0", "status": "PASS" if g_load else "FAIL"},
        "zero_console_error_gate": {"priority": "P0", "status": "PASS" if g_console else "FAIL"},
        "desktop_hud_layout_gate": {
            "priority": "P0",
            "status": "PASS" if g_desk_hud else "FAIL",
            "idle_overlap_count": len(desk_idle_overlaps),
            "drawer_overlap_count": len(desk_drawer_overlaps),
            "overlap_count": len(desk_all_overlaps),
        },
        "mobile_hud_layout_gate": {
            "priority": "P0",
            "status": "PASS" if g_mob_hud else "FAIL",
            "overlap_count": len(report["mobile"]["hud_overlaps"]),
            "clipped_count": len(report["mobile"]["clipped_elements"]),
            "joystick_squashed": joy_squashed,
            "joystick_dimensions": f"{joy_rect.get('width')}x{joy_rect.get('height')}" if joy_rect else None,
        },
        "core_coop_loop_gate": {
            "priority": "P0",
            "status": "PASS" if g_core_loop else "FAIL",
            "key_e_conflict": fl["key_e_conflict_observed"]["emote_triggered_while_holding_camera_key_E"],
            "pip_toggle_ok": fl["pip_visible_on_v"] and fl["pip_hidden_after_v"],
        },
        "2p_local_split_gate": {
            "priority": "P1",
            "status": "PASS" if g_2p else "FAIL",
            "overlap_count": len(report["split_2p"]["hud_overlaps"]),
            "enter_jump_retriggered_menu": report["split_2p"]["enter_jump_retriggered_focused_menu_bug"],
        },
        "online_2p_resilience_gate": {
            "priority": "P1",
            "status": "PASS" if g_online else "FAIL",
            "duplicate_peerjs_scripts": ores["duplicate_peerjs_scripts_leaked"],
            "single_cdn_spof": ores["single_cdn_spof"],
        },
    }

    p0_failures = [
        name for name, g in report["gates"].items()
        if g["priority"] == "P0" and g["status"] == "FAIL"
    ]
    report["p0_failures"] = p0_failures
    report["overall_verdict"] = "PASS" if not p0_failures else "FAIL"

    RESULTS_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_JSON_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(json.dumps(report, indent=2))
    return 0 if not p0_failures else 1


if __name__ == "__main__":
    sys.exit(run_qa_suite())
