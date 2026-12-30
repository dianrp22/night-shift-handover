# Night-shift handover

Turns a hotel's night-shift events and free-text logs into an action-first handover for the morning manager.

**Status:** `POST /handover` works for structured events and free text. The browser view is not built yet.

## Run locally

Needs Node 22.

```sh
nvm use
npm install
cp .env.example .env.local   # then add your Gemini key
npm run dev
```

## API

```sh
jq -n --slurpfile d data/events.json --rawfile p data/night-logs.md \
  '{hotel: $d[0].hotel, events: $d[0].events, proseText: $p, morningDate: "2026-05-30"}' |
  curl -sS https://night-shift-handover-ten.vercel.app/handover \
    -H 'content-type: application/json' --data-binary @-
```

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run check:live   # calls the real model; needs a key in .env.local
```

## Documents

- [BRIEF.md](BRIEF.md): the assessment brief
- [docs/expected-results.md](docs/expected-results.md): the reviewed results for 29 and 30 May 2026
- [DECISIONS.md](DECISIONS.md): decisions and tradeoffs
