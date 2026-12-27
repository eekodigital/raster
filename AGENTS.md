# Raster: notes for agents

Raster is a small, performant, accessibility-first, opinionated charting library for React. It's feature-rich only where that doesn't cost the other goals.

## Principles

- **Accessibility is a requirement.** Each chart should meet WCAG 2.2 AA by itself, without the page having to supply a data table or other alternative. It's never a trade-off to weigh against other features.
- **Keep it small, and judge growth by what it buys.** Every change that adds weight should earn it: a feature users need, a bug fixed, a chart made accessible. Don't add an option for something a chart can just get right. There are no size budgets in the repo, and you shouldn't golf code to save bytes. Report the size change when it's significant, and say what the extra weight buys.
- **Opinionated.** Design the best version of a feature, not every variant of it. Don't add props for things the library can decide.
- **No runtime dependencies.** React and React DOM are the peers, plus `topojson-client`, which is optional and only for the geo chart.

## Working in the repo

- Tests and how to write them: [TESTING.md](TESTING.md).
- Wording, label keys, value states and number formatting: [CONTENT.md](CONTENT.md).
- Commands: see Development in the [README](README.md). Run `pnpm check:dist` after `pnpm build`.
- Anything users will notice needs a changeset (`pnpm changeset`).
- Don't compare Raster with other chart libraries in the code, docs, issues or PRs.
