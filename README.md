# Night-shift handover

Turns a hotel's night-shift events and free-text logs into an action-first handover for the morning manager.

**Status:** `POST /handover` works for structured events. The free-text reader and the browser view are not built yet, so a request with `proseText` returns 503.

## Run locally

Needs Node 22.

```sh
nvm use
npm install
cp .env.example .env.local   # then add your Gemini key
npm run dev
```

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

## Documents

- [BRIEF.md](BRIEF.md): the assessment brief
- [docs/expected-results.md](docs/expected-results.md): the reviewed results for 29 and 30 May 2026
- [DECISIONS.md](DECISIONS.md): decisions and tradeoffs
