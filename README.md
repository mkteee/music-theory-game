# Techno Theory

A gamified quiz for learning the music theory behind techno: scales, intervals, chords, keys and modes.
Fully client-side (Vite + React + TypeScript). Questions are generated and checked with [Tonal](https://github.com/tonaljs/tonal), and progress (XP, levels, streaks, badges) lives in `localStorage`.

## Getting started

Requires [pnpm](https://pnpm.io) 12. pnpm downloads the pinned Node.js version (see `devEngines` in `package.json`) on first install, so the system Node version does not matter.

```bash
pnpm install
pnpm dev        # http://127.0.0.1:5173
```

| Command          | What it does                                        |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Dev server with hot reload                          |
| `pnpm test`      | Unit tests (Vitest)                                 |
| `pnpm lint`      | ESLint (type-aware, strict)                         |
| `pnpm typecheck` | TypeScript project build check                      |
| `pnpm build`     | Production build into `dist/`                       |
| `pnpm preview`   | Serve `dist/` locally with the production CSP       |
| `pnpm test:e2e`  | Playwright E2E tests against the production build   |
| `pnpm verify`    | Everything above: lint, typecheck, unit + E2E tests |

First time only: `pnpm test:e2e:install` downloads Chromium into `.playwright-browsers/` (inside the project, git-ignored), and `git config core.hooksPath .githooks` enables the pre-push hook that runs `pnpm verify`.

### E2E tests

`e2e/quiz.spec.ts` plays 10 questions in a row in every topic on a desktop and an iPhone-sized viewport, answering correctly and continuing alternately by click and by Enter. `e2e/fuzz.spec.ts` plays seeded random rounds with random right/wrong answers and every input method (mouse, touch, number keys, Enter, any piano octave). Answers come from `e2e/solver.ts`, an answer key that reads the prompt like a player and shares no code with the question generators, so the tests also catch wrong questions. Any console error fails a test. The same tests run in the deploy workflow and block the deploy on failure.

## Project layout

```
src/
  theory/      pure music theory: question generators, answer checking (no React)
  game/        pure game logic: XP, levels, streaks, badges, localStorage (validated)
  audio/       Web Audio synth and the mute setting
  components/  React UI (topic grid, lessons, quiz, piano)
```

`theory/` and `game/` are framework-free and covered by unit tests; the UI only wires them together.

## Lessons

Each topic has a short lesson (`src/theory/lessons.ts`): plain text plus examples that are generated from note names, shown on the piano and played. It opens on the first visit and can be reopened from the home screen.

## App icon

The source is `assets/icon.svg`. After changing it, run `scripts/render-icons.mjs` (command in the file) to update the PNGs in `public/`. iOS takes the icon when the app is added to the home screen, so an installed app keeps its old one until it is removed and added again.

## Smart repetition

Every question practises one item, such as D minor. The app stores a strength from 0 to 5 per item, and topic rounds ask missed items up to 16 times as often as solid ones (`src/game/repetition.ts`). The home screen lists what still needs work, and a ring per topic shows how much of it is known (`src/game/mastery.ts`). Item names are stored with the progress, so renaming them loses their strength.

The daily review uses spaced repetition instead (`src/game/memory.ts`). [FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm), through `ts-fsrs`, estimates per item how long it will be remembered, and it is due again when the chance of knowing it drops to 90%. The intervals grow with every review that goes well.

- Every answer counts, also from topic rounds, but only the first correct one of a day.
- Items only asked by ear come back after 7 days at the latest, topics that partly train the ear after 14.
- Overdue items slowly lose strength in the key overview.
- Progress from before this has no dates. It gets estimated ones on loading, spread over the next weeks.

## Sound

Sounds are synthesised with the Web Audio API (`src/audio/player.ts`), there are no audio files. Every question carries the notes to play as data (`src/theory/phrases.ts`), so tests can check what is heard. On iOS the player asks for the `playback` audio session: it sounds even with the silent switch on, and may pause music from other apps during a quiz. Mute the app to avoid that.

## Supply-chain settings

`pnpm-workspace.yaml` hardens installs:

- `minimumReleaseAge: 1440`: versions younger than 24 h are not installed.
- `trustPolicy: no-downgrade`: fails if a package's publish provenance gets weaker.
- `strictDepBuilds: true` + `allowBuilds: {}`: no dependency may run install scripts.
- `blockExoticSubdeps: true`: transitive deps only from the registry.

All versions are pinned exactly and `pnpm-lock.yaml` is committed.

## Daily reminder

`.github/workflows/reminder.yml` sends one web push a day at 22:00 Europe/Berlin. There is no backend: the push is empty, and the service worker (`public/sw.js`) picks the text on the phone from the last training day and streak.

Setup:

1. Open the app from the iPhone home screen, go to **Settings → Turn on reminders** and copy the subscription.
2. Under **Settings → Secrets and variables → Actions** in the GitHub repo, add `PUSH_SUBSCRIPTION` (the copied text) and `VAPID_PRIVATE_KEY` (content of `.secrets/vapid-private-key.txt`).
3. Test it with **Actions → Training reminder → Run workflow**.

Things to know:

- GitHub starts scheduled runs hours late or drops them. So the workflow is scheduled every hour, and the first run to start between 19:00 and 22:00 waits until 22:00 and sends. All others end right away. If none starts in that window, there is no reminder that day, rather than one at night.
- To change the time, edit the hours in `scripts/send-reminder.mjs` and the text in `src/components/Settings.tsx`.
- GitHub disables schedules in public repos after 60 days without repo activity. Re-enable the workflow in the Actions tab.
- If the run fails with "subscription has expired", repeat step 1 and update the secret.
- The key pair comes from `node scripts/generate-push-key.mjs`. A new pair invalidates existing subscriptions.

## Dependency updates and scanning

- Dependabot opens grouped pull requests every Monday (`.github/dependabot.yml`). `deploy.yml` runs all tests on them, and only merging deploys. The Node and pnpm versions in `package.json` and the workflow are updated by hand.
- Dependabot alerts (known vulnerabilities) and push protection (blocks pushing secrets) are switches in the repo settings.

## Deploying

The repo's `index.html` is the Vite *source* entry (it loads `/src/main.tsx`), so it can't be served as is. `pnpm build` compiles everything into `dist/`, and that folder is what gets hosted.

GitHub Pages deploys automatically via `.github/workflows/deploy.yml` on every push to `main`: install with the frozen lockfile, lint, test, build with `BASE_PATH=/<repo>/`, upload `dist/`. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**. With "Deploy from a branch" GitHub additionally publishes the raw repo on every push, which races the workflow and can leave a blank page.

Regression guards (`scripts/smoke-check.mjs`, no dependencies):
- before deploying: `dist/index.html` must not be the source entry and every referenced asset must exist;
- after deploying: the workflow fails if Pages isn't set to "GitHub Actions", or if the live page serves the source entry or its JS/CSS don't load.

Run it yourself with `node scripts/smoke-check.mjs --dist dist` or `node scripts/smoke-check.mjs <url>`.

The build injects the Content-Security-Policy as a `<meta>` tag, because Pages can't set response headers. On a host that can, also send the headers from `vite.config.ts` (`preview.headers`).
