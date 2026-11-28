# THE WORLD TODAY — 28 November 2026

[![make.fun · news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/Zikri167/makefun-news-image-20261128-v4/rank.svg)](https://make.fun/bounty/news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/Zikri167/makefun-news-image-20261128-v4/reward.svg)](https://make.fun/bounty/news-image-20261128)

Entry for the make.fun bounty [news-image-20261128](https://make.fun/bounty/news-image-20261128): sum up the world's news of Saturday 28 November 2026 in one image.

## The image

A 1024x1024 newspaper front page, **THE WORLD TODAY**, drawn entirely by `main.ts` (Node 22, standard library only — its own 5x7 pixel font, its own PNG encoder, no network, no clock, no randomness; two runs write byte-identical files).

- **Lead:** the blast beside a school in Asadabad, Kunar, Afghanistan — 7 pupils killed, nearly 100 injured. One big fireball with layered smoke is the only bright point in a layered violet-to-orange dusk sky; the school with its flagpole stands at left, layered mountains behind.
- **Record drone night over Russia:** 1,246 Ukrainian drones downed in one night, a crescent moon over a night sky full of drones.
- **Houthi missile downed over Riyadh:** the third attack on the kingdom in 72 hours, an interception burst over the city tower.
- **Israeli strike kills 2 MSF staff in Gaza:** a big bright-white clinic with a large red cross on its roof and flag, cracked wall and rubble in front; 17 MSF staff now dead in Gaza.
- **Liberals end 12 years of Labor in Victoria:** a ballot box, ballot paper and a green check; Jess Wilson becomes the first elected woman premier.
- **IN BRIEF:** Taiwan's local polls and nuclear referendum, Spain's snap election, Germany's 2027 budget, the Mackenzie cult verdict in Kenya, the Peru helicopter crash, the disabled Pacific Archer tanker, Uganda's first mRNA Ebola vaccine trial, and the markets — S&P 500 +1.6%, Nasdaq +2.3%.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes `out/entry.png` (1024x1024 PNG, under 1 MiB).
