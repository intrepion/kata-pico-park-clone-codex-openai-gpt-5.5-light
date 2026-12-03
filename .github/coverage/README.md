# Authored coverage

From the repository root with Node.js 24:

```sh
npm ci --prefix .github/coverage --ignore-scripts
npm run --prefix .github/coverage report
```

The report measures the whole authored game in `game.ts`, excluding generated runtime, tests and tooling. It does not enforce a threshold.

Tests drive actual crew selection, movement, stage progression, and mute with deterministic DOM, Canvas, clock, storage, and audio fixtures. The game test interface positions actors for certain puzzle cases. These are not browser rendering tests or uninterrupted playthroughs.
