# Notes for AI agents working in this repo

## Ongoing work: merging widgets 1, 5 and 11 into one app

Widgets 1 (Niue), 5 (Cook Islands) and 11 (Tuvalu) are being merged into one app built from widget5. Before any work on those three widgets, read **[COUNTRY_CONSOLIDATION_PLAN.md](COUNTRY_CONSOLIDATION_PLAN.md)**. It records the current state, the open decisions (which agents must not settle themselves), the next task and a progress log. Update it in the same commit as the work it describes.

## Repo orientation

- One React app per folder under `plugin/` (`widget1`, `widget5`, `widget11`, …). Each one is built and deployed separately (`docker-compose.yml`, `nginx/sites/widgetN.conf`) and served under `/widgetN`.
- Run tests for a widget from its own folder: `CI=true npx craco test --watchAll=false` (widget1, widget5) or `CI=true npx react-scripts test --watchAll=false` (widget11).
- Remotes in the maintainer's fork checkout: `upstream` is `anujdivesh/ocean-plugin`, the source of production; `origin` is `kishkumar96/ocean-plugin`, the fork. Changes reach upstream through PRs from the fork.
- Never commit browser captures (`*.har`, "Recording …" files) or local tool caches. Captures can contain login tokens.
