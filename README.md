# Garden of Agents

A nature-themed dashboard for watching AI agents work together. Stage 2 runs a local server that streams simulation events to the UI. Gemini and Cursor live connections come in later phases.

## Run locally

```bash
npm install
npm run dev
```

This starts:

- the Vite UI at `http://127.0.0.1:5173`
- the local server at `http://127.0.0.1:8787`

The UI is in English. API keys stay on the local server and are never stored in the browser.

## Current runtime

- Local server with live Server-Sent Events
- Simulation mode while Gemini and Cursor are not connected
- Browser fallback simulation if the local server is offline
- Settings can save keys to the local server without returning them to the UI
