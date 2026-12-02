# Contributing

Thanks for taking a look at VoiceMemo Pitch Viewer.

## Development setup

Requirements:

- Node.js 20+
- A modern browser with Web Audio and Module Worker support

```bash
npm test
npm run dev
```

Before submitting a change:

```bash
npm run check
```

## Design constraints

- Keep audio processing local and client-side.
- Do not add a runtime dependency without a clear maintenance reason.
- Preserve the static, buildless frontend unless a framework is demonstrably necessary.
- Do not import user recordings, personal subtitles, API keys, or generated user data into the repository.
- New user-facing strings should be concise and fit the existing Chinese interface.
- Keep keyboard, focus, reduced-motion, and mobile behaviour intact.

## Pull requests

A useful pull request includes:

- the user-visible problem being solved
- a focused implementation
- tests for parsing, signal processing, or data transforms
- browser verification notes when canvas, audio, or download behaviour changes

Avoid unrelated formatting churn. If a change affects pitch accuracy, include the test signal, sample rate, expected frequency, and observed error.

## Signal-processing changes

For `src/pitch.js`:

- preserve the zero-dependency implementation unless there is an explicit design discussion
- add synthetic-signal tests for any new frequency range or edge case
- report whether changes affect octave errors, latency, or browser CPU usage
- keep the analysis worker transferable and interruptible

## Desktop code

`desktop/` contains the maintained macOS implementation. Changes to shared behavior should keep the Web and desktop workflows aligned; when a browser limitation requires a different implementation, document the user-visible consequence in `docs/feature-parity.md`.
