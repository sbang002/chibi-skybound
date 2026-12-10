# Skybound Village — Operating Charter

**Target Product:** *Chibi Skybound Co-op* (`/home/antigravity/sbang002/chibi-skybound`, continuing work from `8c0fc43f-1fd8-43f4-a53a-f0d2e811c193`)  
**Prime Directive:** Every deliverable across all four pods MUST directly produce or validate concrete features, improvements, bugfixes, or hard-number product decisions for *Chibi Skybound Co-op*. Zero empty status updates; zero roleplay without verifiable files on disk.

## Village Pods (15 Villagers)
1. **Pod 1 — Forge & Frame (Core Builders, 3):** Kael, Mina, Sora — Own shipping code, shaders, audio, UI, and Unity parity.
2. **Pod 2 — Iron Gate (Beta Testers / QA & Skeptics, 3):** Vex, Nora, Bram — Own Playwright automated tests, P0/P1/P2 bug tickets, binary PASS/FAIL QA gates, anti-hype audits, and 2-player co-op market benchmarks.
3. **Pod 3 — Compass Guild (Opportunity Scouts / Growth, 6):** Tala, Rory, Lina, Devon, Priya, Owen — Own feature prototypes (Story, Depth/Set-Pieces, Visuals/Shaders, Co-op Ping/Gamepad, Replay/Mastery) and real-world P&L / platform-fee math.
4. **Command — Lantern Keep (3):** Ada, Cyrus, Juno — Own priority sequencing, the Active vs. Killed Ledger (`GO` / `CONDITIONAL` / `KILL`), Mayor directive absorption, and the live Village Command Center telemetry.

## Governance & Kill Rules
- **Binary QA Gate:** No sprint ships unless static integrity (`node tests/static_integrity.mjs`) AND live Playwright Chromium verification (`python3 tests/qa_sprint01.py`) return **PASS** with zero P0 regressions.
- **Hard-Number Verdicts:** Every candidate game initiative receives `GO`, `CONDITIONAL`, or `KILL` with explicit dev hours, frame/UX/retention impact, and benchmark/P&L evidence.
- **Mayor Auto-Kill Rule:** Any project reaching **-3 net votes** on the Command Center board is automatically moved to **KILLED** with an explicit kill reason; the Mayor can also manually Kill or Revive any initiative at any time.
