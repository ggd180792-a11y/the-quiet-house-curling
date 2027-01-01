# The Quiet House

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/ggd180792-a11y/the-quiet-house-curling/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/ggd180792-a11y/the-quiet-house-curling/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

A curling match at dusk, in the browser, offline. Ember (you) against Frost,
an AI skip that reads the house and searches real simulated shots — or two
players on one sheet.

Eight stones each per end, hammer throws last, free-guard zone and hog line
enforced, blank ends keep the hammer. Stones slide, curl late, and clack;
sweeping warms the ice so a stone runs straighter and farther, leaving a
brush trail behind it.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

- **Aim** mouse or arrow keys · **Weight** wheel or W/S · **Curl** A/D
- **Deliver** Space, Enter, or click · **Sweep** hold mouse or Space and work it
- **Shots** 1 Guard · 2 Draw · 3 Freeze · 4 Takeout · F hurries a running stone · H help · P pause · M mute
- The aim panel projects the shot through the real physics before you throw,
  and grades every stone where it rests. Frost comes in three hands —
  Club, Skip, Champion — from the menu.
- The ice changes every end (true, keen, heavy) and the physics, preview and
  AI all read it. Sweeping is directional: hold A/D while brushing to coax
  the line. A pill by the house calls who is counting — or stealing —
  and the skip calls HURRY HARD / WHOA from behind the house. Press **G**
  and your own skip calls the shot for you; the hammer stone glows gold,
  sweeping throws ice spray, a scored end bursts quietly over the house to
  a little applause, and the last stone's line stays faintly on the ice
  while you aim the next one. Ends open with a banner; the snow changes.

Static files under `game/`, no build step, no network requests, no libraries.
`main.ts` hands the game in for the make.fun curling competition, writing the
dossier from `game/` and `screenshots/` with the vendored kit library.
