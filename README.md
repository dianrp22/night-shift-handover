# Night-shift handover

Turns a hotel's night-shift events and free-text logs into an action-first handover for the morning manager.

- **Live page:** https://night-shift-handover-ten.vercel.app
- **API URL:** `POST https://night-shift-handover-ten.vercel.app/handover`

## Run locally

Needs Node 22 and a Gemini API key.

```sh
git clone https://github.com/dianrp22/night-shift-handover.git
cd night-shift-handover
nvm install 22               # only if you do not have Node 22
nvm use 22
npm install
cp .env.example .env.local   # then add your Gemini key
npm run dev                  # open http://localhost:3000
```

## API

Run this in the project folder. It needs `jq`.

```sh
jq -n --slurpfile d data/events.json --rawfile p data/night-logs.md \
  '{hotel: $d[0].hotel, events: $d[0].events, proseText: $p, morningDate: "2026-05-30"}' |
  curl -sS https://night-shift-handover-ten.vercel.app/handover \
    -H 'content-type: application/json' --data-binary @-
```

Bad input returns 400. More than 1 MB, 2,000 events, or 20,000 characters of `proseText` returns 413. A failed reading of the log returns 503.

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run check:live   # calls the real model; needs a key in .env.local
# compare another model, with a wait between rounds:
GEMINI_MODEL=gemini-3.6-flash LIVE_PAUSE_MS=45000 npm run check:live -- sample
```

## Documents

- [BRIEF.md](BRIEF.md): the assessment brief
- [docs/expected-results.md](docs/expected-results.md): the reviewed results for 29 and 30 May 2026
- [DECISIONS.md](DECISIONS.md): decisions and tradeoffs
