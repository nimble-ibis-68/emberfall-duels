# Emberfall Duels

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/nimble-ibis-68/emberfall-duels/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/nimble-ibis-68/emberfall-duels/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Three lanes. One warlord. Every ember counts.**

Emberfall Duels is a complete lane-duel card battler that runs entirely in
the browser — no build step, no libraries, no network requests. You face the
Ashen Warlord across three lanes, summoning ember spirits, frost wardens,
thorn beasts, storm heralds and void acolytes from a 30-card deck, and
trading blows until one hero's life total hits zero.

![Mid-duel table](screenshots/1-cover.jpg)

## What's inside

- **28 original cards** across five families (Ember, Frost, Thorn, Storm,
  Void) — creatures and targeted spells, each with generated SVG artwork,
  flavour text, and readable cost / attack / health values.
- **Six keywords**: Guard (intercepts face attacks), Swift (attacks the turn
  it's played), Drain (heals your hero), Splash (hits adjacent lanes),
  Shield (ignores the first damage), Rage (+2 Attack after surviving damage).
- **An evaluator AI** that scores lanes, trades, removal and lethal, and
  plays one visible move at a time. Three difficulties — Casual, Duelist,
  Warlord — change the Warlord's life total and how sharply he plays.
- **Full game flow**: animated title screen with a card fan and rising
  embers, difficulty select, How to Play, energy that grows 1→10, draw /
  fatigue, combat log, turn banners, pause (Esc/P), concede, restart, and
  victory/defeat screens with duel statistics.
- **Juice everywhere**: card hover lift and fan, summon pops, attack lunges,
  damage flashes with floating numbers, shield rings, particle bursts,
  life-orb pulses, and synthesized WebAudio sound effects (draw, play,
  attack, hit, heal, win/lose jingles) with a mute toggle.
- **Mouse and keyboard**: click cards, lanes and targets, or play entirely
  with `1`–`7` (select card), `←`/`→` (choose lane), `Enter` (confirm /
  attack), `Space` (end turn), `Esc` (cancel / pause).

## How to play

1. Pick a difficulty and begin the duel. You draw 5 cards; energy refills
   and grows by 1 each round (up to 10).
2. Click a card in your hand, then a glowing lane (creatures) or a glowing
   target (spells). One creature per lane per side.
3. Click a ready creature (green glow) to attack: it strikes the enemy
   creature in its lane, a Guard if that lane is empty, or the Warlord
   himself. Defenders strike back.
4. Reduce the Warlord to 0 life before he does the same to you.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or simply open `game/index.html` in a desktop browser — everything is
static and works offline.

Deterministic screenshot scenes (real game states, used for the entry
screenshots): `?shot=title`, `?shot=play`, `?shot=clash`, `?shot=win`,
each accepting `&seed=N`.

## Layout

- `game/index.html` — title screen, duel table, overlays
- `game/src/cards.js` — the 28-card pool and generated card-face art
- `game/src/ai.js` — the Warlord's move evaluator
- `game/src/audio.js` — synthesized sound effects
- `game/src/main.js` — game state, combat, rendering, input, shot scenes
- `game/src/style.css` — table, cards and animation
- `main.ts` / `serve.ts` / `vendor/` — make.fun entry packaging and dev server
