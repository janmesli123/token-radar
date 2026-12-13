# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/janmesli123/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/janmesli123/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: 198 pre-token protocols ranked by fitted implied value, with a farm plan for each. The value model (radar-4) is fitted at run time on the 119 protocols whose token already trades with a market cap on record: log market cap on log TVL, log age with no token (age plus 365 days), seven-day growth and category group, with the age and growth coefficients from a ridge regression and the rest refitted by median regression so extreme market caps cannot drag them. It is validated held out in 5 folds (R2 0.1671, median error 84.2%, 33% within 2x); the board covers all 40 watchlist protocols plus 158 launch candidates below the floor.

## Run it

```sh
node main.ts
```

It reads `/input/snapshot.json` and writes the board, the dashboard data, the dashboard, the screenshots and the dossier to `/output`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ntc7abtz&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
