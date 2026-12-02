# Storm Ship
Static game, no build step. Run: `cd storm-ship && python3 -m http.server 8000` then open http://localhost:8000 (or just open index.html).
Files: index.html, style.css, game.js (UI), state.js (pure game state module, no DOM/network), tests/sim.js (node logic sim: `node tests/sim.js`).
Debug: `?seed=123` fixes the random-mode seed.
