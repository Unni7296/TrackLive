# TrackLive

Train app idea by Unni: like Where Is My Train, but one screen shows the
trains ahead, behind and crossing on the same track.

## What is built

- `server.js` - backend. Holds the RailCore API key on the server only,
  fetches live station boards for Ernakulam Town, Kottayam and Kollam,
  classifies every train in the section as ahead / behind / crossing
  relative to your train, caches for 60 seconds to save API requests.
- `public/index.html` - track screen. Green = my train, blue = ahead,
  amber = behind, pink = crossing (opposite track). Auto-refresh 60s.

## Run locally

```bash
RAILCORE_KEY=your_key_here node server.js
# open http://localhost:3000
```

Never put the key in the app or in this repo. Free RailCore plan:
500 requests/month. One refresh = 3 station boards, cached 60s, so
keep refresh slow on the free plan. Starter plan (Rs 699/month,
40,000 requests) is for public launch.

## Android app next steps

1. Deploy backend on a small server (Railway / Render / VPS), set
   `RAILCORE_KEY` as an environment variable there.
2. Wrap `public/` with Capacitor, or rebuild the screen in Flutter
   calling `GET /api/section?train=66321`.
3. Add train search (any train number), then generalise sections
   beyond Ernakulam-Kollam using the train route from RailCore.
4. Play Store: developer account (one-time $25), privacy policy,
   "not affiliated with Indian Railways" disclaimer.

## API

`GET /api/section?train=66321` returns stations, all trains in the
section with relation (my/ahead/behind/crossing), gap_km, delay,
platform and last reported time.
