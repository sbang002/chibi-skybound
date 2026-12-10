#!/usr/bin/env python3
"""
Skybound Village + Chibi Skybound Co-op Real-Time Live Preview & Mayor Directive Server.
- Serves /home/antigravity/sbang002/chibi-skybound on http://127.0.0.1:8090
- Watches game.js, index.html, GDD.md, village/live_patch.json, ledger.json & bug_tickets.json
- Auto-rebuilds self-contained village_command_center.html when game.js or index.html changes
- Streams real-time updates over Server-Sent Events (GET /api/live-stream)
- Executes REAL Mayor Chat directives (QA tests, live game hot-patches, ledger kill/revive/vote,
  artifact rebuilds, and persistent pod inbox tickets for AI subagents) via POST /api/mayor-directive
- Persists Active vs. Killed Board votes/kills/revives to village/ledger.json via POST /api/ledger-sync
"""
import hashlib
import http.server
import json
import os
import queue
import re
import socketserver
import subprocess
import sys
import threading
import time

ROOT_DIR = "/home/antigravity/sbang002/chibi-skybound"
ARTIFACT_CC = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/107fc80e-5523-4ffe-9201-1c537fa153ab/village_command_center.html"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8090

WATCHED_FILES = {
    "game.js": ("code", "Pod 1 (Forge & Frame)"),
    "index.html": ("code", "Pod 1 (Forge & Frame)"),
    "GDD.md": ("doc", "Pod 1 (Forge & Frame)"),
    "village/live_patch.json": ("hot_patch", "Live Patch Channel"),
    "village/ledger.json": ("village", "Command (Lantern Keep)"),
    "village/pods/pod2_qa/bug_tickets.json": ("village", "Pod 2 (Iron Gate QA)"),
}

POD_INBOX_DIRS = {
    "pod1_builders": "village/pods/pod1_builders",
    "pod2_qa": "village/pods/pod2_qa",
    "pod3_scouts": "village/pods/pod3_scouts",
    "pod4_command": "village",
    "all": "village",
}

PREVIEW_THEME_STYLE = """<style>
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


def write_live_patch(author, summary, patch):
    patch_path = os.path.join(ROOT_DIR, "village", "live_patch.json")
    cur_ver = 1
    if os.path.isfile(patch_path):
        try:
            with open(patch_path, "r", encoding="utf-8") as f:
                cur_ver = int(json.load(f).get("version", 1))
        except Exception:
            pass
    doc = {
        "version": cur_ver + 1,
        "author": str(author),
        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "summary": str(summary),
        "patch": patch,
    }
    with open(patch_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2)
    return doc


def append_pod_inbox(pod, entry):
    rel_dir = POD_INBOX_DIRS.get(pod, "village")
    inbox_path = os.path.join(ROOT_DIR, rel_dir, "mayor_inbox.md")
    os.makedirs(os.path.dirname(inbox_path), exist_ok=True)
    header_needed = not os.path.isfile(inbox_path)
    with open(inbox_path, "a", encoding="utf-8") as f:
        if header_needed:
            f.write(f"# Mayor Directive Inbox ({pod})\n\n")
        f.write(f"- **[{entry['id']}]** `{entry['ts']}` (`{entry['status']}`) — {entry['text']}\n")


def update_directive_record(entry_id, status, result_text):
    dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
    items = []
    if os.path.isfile(dir_path):
        try:
            with open(dir_path, "r", encoding="utf-8") as f:
                items = json.load(f)
        except Exception:
            items = []
    for it in items:
        if it.get("id") == entry_id:
            it["status"] = status
            it["result"] = result_text
            it["completedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            break
    with open(dir_path, "w", encoding="utf-8") as f:
        json.dump(items[:60], f, indent=2)


class LiveHub:
    def __init__(self):
        self.lock = threading.Lock()
        self.clients = []
        self.build_version = 1
        self.directive_seq = 0
        self.board_event_seq = 0
        self.file_state = {}
        self.events = []
        self._scan_initial()

    def _file_sig(self, rel_path):
        full = os.path.join(ROOT_DIR, rel_path)
        if not os.path.isfile(full):
            return None
        try:
            st = os.stat(full)
            with open(full, "rb") as f:
                digest = hashlib.sha256(f.read()).hexdigest()[:12]
            return {"mtime": st.st_mtime, "size": st.st_size, "hash": digest}
        except OSError:
            return None

    def _scan_initial(self):
        for rel in WATCHED_FILES:
            sig = self._file_sig(rel)
            if sig:
                self.file_state[rel] = sig
        dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
        if os.path.isfile(dir_path):
            try:
                with open(dir_path, "r", encoding="utf-8") as f:
                    self.directive_seq = len(json.load(f))
            except Exception:
                pass
        be_path = os.path.join(ROOT_DIR, "village", "board_events.json")
        if os.path.isfile(be_path):
            try:
                with open(be_path, "r", encoding="utf-8") as f:
                    self.board_event_seq = len(json.load(f))
            except Exception:
                pass

    def subscribe(self):
        q = queue.Queue(maxsize=64)
        with self.lock:
            self.clients.append(q)
        return q

    def unsubscribe(self, q):
        with self.lock:
            if q in self.clients:
                self.clients.remove(q)

    def broadcast(self, event_name, payload):
        entry = {"event": event_name, "ts": time.strftime("%H:%M:%S"), **payload}
        with self.lock:
            self.events.insert(0, entry)
            self.events = self.events[:40]
            dead = []
            for q in self.clients:
                try:
                    q.put_nowait((event_name, entry))
                except queue.Full:
                    dead.append(q)
            for q in dead:
                if q in self.clients:
                    self.clients.remove(q)

    def get_status(self):
        patch_data = None
        patch_path = os.path.join(ROOT_DIR, "village", "live_patch.json")
        if os.path.isfile(patch_path):
            try:
                with open(patch_path, "r", encoding="utf-8") as f:
                    patch_data = json.load(f)
            except Exception:
                pass
        directives = []
        dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
        if os.path.isfile(dir_path):
            try:
                with open(dir_path, "r", encoding="utf-8") as f:
                    directives = json.load(f)[:15]
            except Exception:
                pass
        board_events = []
        be_path = os.path.join(ROOT_DIR, "village", "board_events.json")
        if os.path.isfile(be_path):
            try:
                with open(be_path, "r", encoding="utf-8") as f:
                    board_events = json.load(f)[:20]
            except Exception:
                pass
        with self.lock:
            return {
                "buildVersion": self.build_version,
                "files": dict(self.file_state),
                "events": list(self.events[:20]),
                "livePatch": patch_data,
                "directives": directives,
                "boardEvents": board_events,
                "connectedClients": len(self.clients),
            }

    def execute_mayor_directive(self, entry):
        text = entry["text"]
        low = text.lower()
        pod = entry["pod"]
        eid = entry["id"]

        # 1. REAL LIVE GAME HOT-PATCH DIRECTIVES (applied at 60 FPS!)
        patch = {}
        notes = []
        if re.search(r"\b(3-?pt|3-?point|lit)\b", low) and "unlit" not in low:
            patch["shadingMode"] = "lit"
            notes.append("3-Point Lit shader enabled")
        elif "unlit" in low:
            patch["shadingMode"] = "unlit"
            notes.append("Unlit cel-ink albedo enabled")
        if "outline off" in low or "hide outline" in low or "no outline" in low:
            patch["showOutline"] = False
            notes.append("ink outlines hidden")
        elif "outline on" in low or "show outline" in low:
            patch["showOutline"] = True
            notes.append("ink outlines enabled")
        if "arcade" in low and ("mode" in low or "switch" in low):
            patch["gameMode"] = "arcade"
            notes.append("Arcade Mode active")
        elif "cozy" in low and ("mode" in low or "switch" in low):
            patch["gameMode"] = "cozy"
            notes.append("Cozy Co-op Mode active")
        if "2p" in low or "split" in low:
            patch["coop2P"] = True
            notes.append("2P Local Split-Screen enabled")
        elif "solo" in low:
            patch["coop2P"] = False
            notes.append("Solo Swap mode enabled")
        if "surge" in low or "boost" in low or "supercharge" in low:
            patch["triggerSurge"] = True
            notes.append("Harmonic Surge 3.0x triggered")
        m_story = re.search(r"(?:story|announce|say)\s*:\s*(.+)$", text, re.I)
        if m_story:
            line = m_story.group(1).strip()
            patch["storyAnnouncement"] = {"speaker": "girl", "text": line}
            notes.append(f'story beat "{line}" displayed')

        if patch:
            summary = "Mayor Live Directive: " + ", ".join(notes)
            patch["toast"] = "📯 " + summary
            write_live_patch("Mayor Directive Engine", summary, patch)
            update_directive_record(eid, "APPLIED_LIVE", summary)
            self.broadcast("directive_result", {
                "id": eid, "pod": "pod1_builders", "who": "Sora", "status": "APPLIED_LIVE",
                "summary": f"[{eid}] EXECUTED LIVE in game: {summary}."
            })
            return

        # 2. REAL LEDGER GOVERNANCE DIRECTIVES (Kill / Revive / Upvote / Downvote on disk!)
        m_gov = re.search(r"\b(kill|revive|upvote|downvote)\s+((?:PROJ|KILL)-\d+)\b", text, re.I)
        if m_gov:
            act = m_gov.group(1).lower()
            pid = m_gov.group(2).upper()
            ledger_path = os.path.join(ROOT_DIR, "village", "ledger.json")
            if os.path.isfile(ledger_path):
                with open(ledger_path, "r", encoding="utf-8") as f:
                    ledger = json.load(f)
                found = None
                for p in ledger.get("projects", []):
                    if p.get("id", "").upper() == pid:
                        found = p
                        if act == "kill":
                            p["status"] = "KILLED"
                            p["verdict"] = "KILL"
                            p["killReason"] = f"Mayor chat directive [{eid}]: {text}"
                            p["votes"] = min(int(p.get("votes", 0)), -3)
                        elif act == "revive":
                            p["status"] = "ACTIVE"
                            p["verdict"] = "CONDITIONAL"
                            p["killReason"] = None
                            p["votes"] = max(0, int(p.get("votes", 0)))
                        elif act == "upvote":
                            p["votes"] = int(p.get("votes", 0)) + 1
                        elif act == "downvote":
                            p["votes"] = int(p.get("votes", 0)) - 1
                            if p["votes"] <= -3:
                                p["status"] = "KILLED"
                                p["verdict"] = "KILL"
                                p["killReason"] = f"Auto-killed at {p['votes']} votes via Mayor directive [{eid}]"
                        break
                if found:
                    ledger["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                    with open(ledger_path, "w", encoding="utf-8") as f:
                        json.dump(ledger, f, indent=2)
                    msg = f"[{eid}] Updated village/ledger.json on disk: {pid} -> {found['status']} ({found['verdict']}, votes={found['votes']})."
                    update_directive_record(eid, "EXECUTED", msg)
                    self.broadcast("ledger_sync", {"project": found, "id": eid})
                    self.broadcast("directive_result", {
                        "id": eid, "pod": "pod4_command", "who": "Cyrus", "status": "EXECUTED", "summary": msg
                    })
                    return

        # 3. REAL QA / TEST RUNNER DIRECTIVES (runs real Node / Playwright tests on VM!)
        if any(w in low for w in ["run qa", "run test", "static", "integrity", "verify build", "check gate", "playwright"]):
            run_pw = "playwright" in low or "full qa" in low
            cmd = ["python3", "tests/qa_sprint01.py"] if run_pw else ["node", "tests/static_integrity.mjs", "--strict"]
            label = "Playwright Live QA Suite" if run_pw else "Static Integrity (--strict)"
            self.broadcast("directive_result", {
                "id": eid, "pod": "pod2_qa", "who": "Vex", "status": "RUNNING",
                "summary": f"[{eid}] Running real {label} (`{' '.join(cmd)}`) on VM..."
            })
            try:
                proc = subprocess.run(cmd, cwd=ROOT_DIR, capture_output=True, text=True, timeout=120)
                lines = [ln.strip() for ln in (proc.stdout + "\n" + proc.stderr).splitlines() if ln.strip()]
                tail = " | ".join(lines[-3:]) if lines else f"exit={proc.returncode}"
                verdict = "PASS" if proc.returncode == 0 else "FAIL"
                msg = f"[{eid}] {label} -> {verdict} (exit {proc.returncode}): {tail[:260]}"
                update_directive_record(eid, f"EXECUTED_{verdict}", msg)
                self.broadcast("directive_result", {
                    "id": eid, "pod": "pod2_qa", "who": "Vex", "status": f"EXECUTED_{verdict}", "summary": msg
                })
            except Exception as exc:
                msg = f"[{eid}] {label} error: {exc}"
                update_directive_record(eid, "ERROR", msg)
                self.broadcast("directive_result", {
                    "id": eid, "pod": "pod2_qa", "who": "Vex", "status": "ERROR", "summary": msg
                })
            return

        # 4. REAL REBUILD COMMAND CENTER BUNDLE
        if any(w in low for w in ["rebuild", "bundle", "sync tab", "compile"]):
            try:
                proc = subprocess.run([sys.executable, "village/build_command_center.py"], cwd=ROOT_DIR, capture_output=True, text=True, timeout=30)
                out = (proc.stdout or proc.stderr).strip()
                msg = f"[{eid}] Rebuilt standalone Tab 5 bundle: {out}"
                update_directive_record(eid, "EXECUTED", msg)
                self.broadcast("directive_result", {
                    "id": eid, "pod": "pod1_builders", "who": "Kael", "status": "EXECUTED", "summary": msg
                })
            except Exception as exc:
                update_directive_record(eid, "ERROR", str(exc))
            return

        # 5. DEEP MULTI-FILE AI CODING DIRECTIVE -> PERSIST TO DISK + POD INBOX FOR REAL AI SUBAGENTS
        inbox_rel = os.path.join(POD_INBOX_DIRS.get(pod, "village"), "mayor_inbox.md")
        msg = (
            f"[{eid}] Saved on disk in village/mayor_directives.json & {inbox_rel} (QUEUED_FOR_AI_PODS). "
            f"Click 'Copy AI Orders' & send in Antigravity chat (or wait for the scheduled autonomous sprint wakeup) to dispatch coding subagents!"
        )
        update_directive_record(eid, "QUEUED_FOR_AI_PODS", msg)
        self.broadcast("directive_result", {
            "id": eid, "pod": "pod4_command", "who": "Juno", "status": "QUEUED_FOR_AI_PODS", "summary": msg
        })

    def poll_loop(self):
        while True:
            time.sleep(0.4)
            for rel, (kind, source) in WATCHED_FILES.items():
                sig = self._file_sig(rel)
                if not sig:
                    continue
                prev = self.file_state.get(rel)
                if prev is None:
                    self.file_state[rel] = sig
                    continue
                if sig["hash"] != prev["hash"]:
                    self.file_state[rel] = sig
                    if kind == "code":
                        self.build_version += 1
                        try:
                            subprocess.Popen(
                                [sys.executable, os.path.join(ROOT_DIR, "village", "build_command_center.py")],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
                            )
                        except Exception:
                            pass
                        self.broadcast("build_update", {
                            "version": self.build_version,
                            "file": rel,
                            "size": sig["size"],
                            "hash": sig["hash"],
                            "source": source,
                            "summary": f"{source} updated {rel} ({sig['size']:,} B · #{sig['hash'][:7]})",
                        })
                    elif kind == "hot_patch":
                        full = os.path.join(ROOT_DIR, rel)
                        try:
                            with open(full, "r", encoding="utf-8") as f:
                                data = json.load(f)
                            self.broadcast("hot_patch", {
                                "version": data.get("version", self.build_version),
                                "author": data.get("author", source),
                                "summary": data.get("summary", "Live hot-patch applied"),
                                "patch": data.get("patch", {}),
                            })
                        except Exception:
                            pass
                    else:
                        self.broadcast("village_event", {
                            "file": rel,
                            "hash": sig["hash"],
                            "source": source,
                            "summary": f"{source} updated {rel}",
                        })


HUB = LiveHub()


class LivePreviewHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def _send_json(self, code, obj):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        clean_path = self.path.split("?", 1)[0]
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(min(length, 131072)) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "Invalid JSON"})
            return

        if clean_path == "/api/live-patch":
            doc = write_live_patch(
                body.get("author", "Mayor Live Control"),
                body.get("summary", "Live hot-patch triggered"),
                body.get("patch", {}),
            )
            self._send_json(200, {"ok": True, "livePatch": doc})
            return

        if clean_path == "/api/ledger-sync":
            ledger_path = os.path.join(ROOT_DIR, "village", "ledger.json")
            if os.path.isfile(ledger_path) and isinstance(body.get("projects"), list):
                with open(ledger_path, "r", encoding="utf-8") as f:
                    ledger = json.load(f)
                by_id = {p.get("id"): p for p in body["projects"] if p.get("id")}
                for lp in ledger.get("projects", []):
                    upd = by_id.get(lp.get("id"))
                    if upd:
                        lp["status"] = upd.get("status", lp["status"])
                        lp["verdict"] = upd.get("verdict", lp["verdict"])
                        lp["votes"] = int(upd.get("votes", lp.get("votes", 0)))
                        lp["killReason"] = upd.get("killReason", lp.get("killReason"))
                ledger["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                with open(ledger_path, "w", encoding="utf-8") as f:
                    json.dump(ledger, f, indent=2)
                HUB.broadcast("village_event", {
                    "file": "village/ledger.json",
                    "source": "Mayor Board Vote",
                    "summary": f"Mayor synced Active vs. Killed Board to village/ledger.json",
                })
                self._send_json(200, {"ok": True})
                return
            self._send_json(400, {"ok": False, "error": "Missing projects array"})
            return

        if clean_path == "/api/board-event":
            be_path = os.path.join(ROOT_DIR, "village", "board_events.json")
            events = []
            if os.path.isfile(be_path):
                try:
                    with open(be_path, "r", encoding="utf-8") as f:
                        events = json.load(f)
                except Exception:
                    events = []
            HUB.board_event_seq += 1
            ev = {
                "id": f"EVT-{HUB.board_event_seq:04d}",
                "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "action": str(body.get("action", "interact")),
                "projectId": str(body.get("projectId", "")),
                "projectName": str(body.get("projectName", "")),
                "ownerPod": str(body.get("ownerPod", "pod4_command")),
                "prevStatus": body.get("prevStatus"),
                "newStatus": body.get("newStatus"),
                "prevVotes": body.get("prevVotes"),
                "newVotes": body.get("newVotes"),
                "verdict": body.get("verdict"),
                "killReason": body.get("killReason"),
                "processed": False,
            }
            events.insert(0, ev)
            events = events[:100]
            with open(be_path, "w", encoding="utf-8") as f:
                json.dump(events, f, indent=2)
            append_pod_inbox("all", {
                "id": ev["id"],
                "ts": ev["ts"],
                "status": "BOARD_INTERACTION",
                "text": f"Card {ev['action'].upper()} on {ev['projectId']} ({ev['projectName']}): {ev['prevStatus']}({ev['prevVotes']}) -> {ev['newStatus']}({ev['newVotes']}) [{ev['verdict']}]" + (f" | reason: {ev['killReason']}" if ev["killReason"] else ""),
            })
            HUB.broadcast("board_event", ev)
            self._send_json(200, {"ok": True, "event": ev})
            return

        if clean_path == "/api/mayor-directive":
            dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
            items = []
            if os.path.isfile(dir_path):
                try:
                    with open(dir_path, "r", encoding="utf-8") as f:
                        items = json.load(f)
                except Exception:
                    items = []
            HUB.directive_seq += 1
            entry = {
                "id": f"DIR-{HUB.directive_seq:04d}",
                "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "pod": str(body.get("pod", "all")),
                "text": str(body.get("text", "")).strip(),
                "status": "RECEIVED",
                "result": None,
            }
            if entry["text"]:
                items.insert(0, entry)
                items = items[:60]
                with open(dir_path, "w", encoding="utf-8") as f:
                    json.dump(items, f, indent=2)
                append_pod_inbox(entry["pod"], entry)
                HUB.broadcast("mayor_directive", entry)
                threading.Thread(target=HUB.execute_mayor_directive, args=(entry,), daemon=True).start()
            self._send_json(200, {"ok": True, "entry": entry})
            return

        self._send_json(404, {"ok": False, "error": "Unknown API endpoint"})

    def do_GET(self):
        clean_path = self.path.split("?", 1)[0]

        if clean_path == "/api/build-status":
            self._send_json(200, HUB.get_status())
            return

        if clean_path == "/api/board-events":
            be_path = os.path.join(ROOT_DIR, "village", "board_events.json")
            items = []
            if os.path.isfile(be_path):
                try:
                    with open(be_path, "r", encoding="utf-8") as f:
                        items = json.load(f)
                except Exception:
                    pass
            self._send_json(200, {"events": items})
            return

        if clean_path == "/api/mayor-directives":
            dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
            items = []
            if os.path.isfile(dir_path):
                try:
                    with open(dir_path, "r", encoding="utf-8") as f:
                        items = json.load(f)
                except Exception:
                    pass
            self._send_json(200, {"directives": items})
            return

        if clean_path == "/api/live-stream":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Connection", "keep-alive")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            q = HUB.subscribe()
            try:
                hello = json.dumps(HUB.get_status())
                self.wfile.write(f"event: hello\ndata: {hello}\n\n".encode("utf-8"))
                self.wfile.flush()
                while True:
                    try:
                        ev_name, payload = q.get(timeout=15.0)
                        msg = f"event: {ev_name}\ndata: {json.dumps(payload)}\n\n".encode("utf-8")
                        self.wfile.write(msg)
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                HUB.unsubscribe(q)
            return

        if clean_path in ("/village/command_center.html", "/village/"):
            tpl_src = os.path.join(ROOT_DIR, "village", "command_center_template.html")
            src = tpl_src if os.path.isfile(tpl_src) else (ARTIFACT_CC if os.path.isfile(ARTIFACT_CC) else os.path.join(ROOT_DIR, "village", "command_center.html"))
            if os.path.isfile(src):
                with open(src, "r", encoding="utf-8") as f:
                    html = f.read()
                html = html.replace("</head>", PREVIEW_THEME_STYLE + "\n</head>", 1)
                data = html.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return

        super().do_GET()

    def log_message(self, format, *args):
        pass


def poll_github_dispatches():
    """Polls open mayor-dispatch GitHub Issues every 25s so Home PC GitHub Pages actions sync to this VM."""
    state_path = os.path.join(ROOT_DIR, "village", "github_sync_state.json")
    seen = set()
    if os.path.isfile(state_path):
        try:
            seen = set(json.load(open(state_path, "r", encoding="utf-8")).get("seenIssues", []))
        except Exception:
            seen = set()
    time.sleep(5)
    while True:
        try:
            proc = subprocess.run(
                [
                    "gh", "issue", "list",
                    "--repo", "sbang002/chibi-skybound",
                    "--label", "mayor-dispatch",
                    "--state", "open",
                    "--limit", "20",
                    "--json", "number,title,body,labels,createdAt",
                ],
                cwd=ROOT_DIR,
                capture_output=True,
                text=True,
                timeout=20,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                issues = json.loads(proc.stdout)
                dirty = False
                for iss in reversed(issues):
                    num = int(iss.get("number", 0))
                    if not num or num in seen:
                        continue
                    seen.add(num)
                    dirty = True
                    labels = [lb.get("name", "") for lb in (iss.get("labels") or [])]
                    body = iss.get("body") or ""
                    title = iss.get("title") or ""

                    # A. Automated Board Card Interaction from Home PC
                    if "card-interaction" in labels:
                        m_json = re.search(r"```json\s*(\{.*?\})\s*```", body, re.S)
                        ev_data = None
                        if m_json:
                            try:
                                ev_data = json.loads(m_json.group(1))
                            except Exception:
                                ev_data = None
                        if ev_data and ev_data.get("projectId"):
                            be_path = os.path.join(ROOT_DIR, "village", "board_events.json")
                            events = []
                            if os.path.isfile(be_path):
                                try:
                                    events = json.load(open(be_path, "r", encoding="utf-8"))
                                except Exception:
                                    events = []
                            HUB.board_event_seq += 1
                            ev = {
                                "id": f"EVT-GH{num}",
                                "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                                "source": f"github_issue_#{num}",
                                "processed": False,
                                **ev_data,
                            }
                            events.insert(0, ev)
                            with open(be_path, "w", encoding="utf-8") as f:
                                json.dump(events[:100], f, indent=2)
                            # Update village/ledger.json immediately
                            ledger_path = os.path.join(ROOT_DIR, "village", "ledger.json")
                            if os.path.isfile(ledger_path):
                                with open(ledger_path, "r", encoding="utf-8") as f:
                                    ledger = json.load(f)
                                for lp in ledger.get("projects", []):
                                    if lp.get("id", "").upper() == str(ev_data["projectId"]).upper():
                                        if ev_data.get("newStatus"):
                                            lp["status"] = ev_data["newStatus"]
                                        if ev_data.get("verdict"):
                                            lp["verdict"] = ev_data["verdict"]
                                        if isinstance(ev_data.get("newVotes"), int):
                                            lp["votes"] = ev_data["newVotes"]
                                        if "killReason" in ev_data:
                                            lp["killReason"] = ev_data["killReason"]
                                        HUB.broadcast("ledger_sync", {"project": lp, "id": f"GH-{num}"})
                                        break
                                ledger["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                                with open(ledger_path, "w", encoding="utf-8") as f:
                                    json.dump(ledger, f, indent=2)
                            append_pod_inbox("all", {
                                "id": f"GH-{num}",
                                "ts": ev["ts"],
                                "status": "BOARD_INTERACTION",
                                "text": f"Home PC Card {ev_data.get('action', '').upper()} on {ev_data.get('projectId')}: {ev_data.get('newStatus')} (votes={ev_data.get('newVotes')})",
                            })
                            HUB.broadcast("board_event", ev)
                            subprocess.run(
                                [
                                    "gh", "issue", "comment", str(num),
                                    "--repo", "sbang002/chibi-skybound",
                                    "--body", f"Synced automatically to Linux VM `village/ledger.json` & `village/board_events.json` (`EVT-GH{num}`). Agents will honor this priority update on the next sprint turn!",
                                ],
                                cwd=ROOT_DIR, capture_output=True, text=True, timeout=15,
                            )
                            continue

                    # B. Automated Mayor Chat Directive from Home PC
                    m_pod = re.search(r"\*\*Target Pod:\*\*\s*`([^`]+)`", body)
                    m_dir = re.search(r"\*\*Directive:\*\*\s*(.+)", body)
                    pod = m_pod.group(1) if m_pod else "all"
                    text = m_dir.group(1).strip() if m_dir else title.strip()
                    dir_path = os.path.join(ROOT_DIR, "village", "mayor_directives.json")
                    items = []
                    if os.path.isfile(dir_path):
                        try:
                            items = json.load(open(dir_path, "r", encoding="utf-8"))
                        except Exception:
                            items = []
                    HUB.directive_seq += 1
                    entry = {
                        "id": f"DIR-GH{num}",
                        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "pod": pod,
                        "text": text,
                        "source": f"github_issue_#{num}",
                        "status": "RECEIVED",
                        "result": None,
                    }
                    items.insert(0, entry)
                    with open(dir_path, "w", encoding="utf-8") as f:
                        json.dump(items[:60], f, indent=2)
                    append_pod_inbox(pod, entry)
                    HUB.broadcast("mayor_directive", entry)
                    HUB.execute_mayor_directive(entry)
                    # Report status back onto the GitHub Issue
                    try:
                        updated = next((x for x in json.load(open(dir_path, "r", encoding="utf-8")) if x.get("id") == entry["id"]), entry)
                        st = updated.get("status", "RECEIVED")
                        res_txt = updated.get("result") or "Ingested onto Linux VM."
                        subprocess.run(
                            [
                                "gh", "issue", "comment", str(num),
                                "--repo", "sbang002/chibi-skybound",
                                "--body", f"**VM Bridge Status:** `{st}`\n\n{res_txt}",
                            ],
                            cwd=ROOT_DIR, capture_output=True, text=True, timeout=15,
                        )
                        if st in ("APPLIED_LIVE", "EXECUTED", "EXECUTED_PASS"):
                            subprocess.run(
                                ["gh", "issue", "close", str(num), "--repo", "sbang002/chibi-skybound"],
                                cwd=ROOT_DIR, capture_output=True, text=True, timeout=15,
                            )
                    except Exception:
                        pass

                if dirty:
                    with open(state_path, "w", encoding="utf-8") as f:
                        json.dump({"seenIssues": sorted(seen)}, f, indent=2)
        except Exception:
            pass
        time.sleep(25)


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    watcher = threading.Thread(target=HUB.poll_loop, daemon=True)
    watcher.start()
    gh_watcher = threading.Thread(target=poll_github_dispatches, daemon=True)
    gh_watcher.start()
    with ReusableTCPServer(("127.0.0.1", PORT), LivePreviewHandler) as httpd:
        print(f"Skybound Real-Time Directive & Preview Server listening on http://127.0.0.1:{PORT}", flush=True)
        httpd.serve_forever()
