# The Quiet House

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
- **Shots** 1 Guard · 2 Draw · 3 Freeze · 4 Takeout · H help · P pause · M mute

Static files under `game/`, no build step, no network requests, no libraries.
`main.ts` hands the game in for the make.fun curling competition, writing the
dossier from `game/` and `screenshots/` with the vendored kit library.
