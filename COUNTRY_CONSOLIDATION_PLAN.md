# Consolidate Cook Islands, Niue and Tuvalu into one forecast app

This is the working plan for merging widget5 (Cook Islands), widget1 (Niue) and widget11 (Tuvalu) into one app. Any agent or person can pick it up from here. It holds the plan, the facts it rests on, the decisions still open and a log of progress. Update it in the same commit as the work it describes.

## How to use this document (read first)

1. **Read the whole file before changing anything.** The facts are a snapshot from 2026-12-22. Before relying on a commit, file path or count, check it against the current code. If something has changed, correct it here and say so in the progress log.
2. **Find where things stand.** Look at the **Status** table, then at the first unchecked task in the active milestone.
3. **Don't settle an open decision yourself.** Items under **Open decisions** belong to the people named there. If a task depends on one that is still open, stop and ask the user. Mark the task blocked and give the reason.
4. **Work in an isolated checkout.** Use a branch or worktree created from the baseline in **Current state**. Never use the user's own `main`: it has diverged from the fork and holds untracked files that must be kept.
5. **Keep each milestone reviewable on its own.** Make one branch per milestone and a PR per milestone, or per part where noted. Don't mix a directory move with functional changes.
6. **When you finish a task:** tick its box, add a dated line to the **Progress log** with the branch, the commits and how you checked the work, and update the Status table.
7. **Deploying is not your job.** Releases are done by the user, and backend changes by the backend owner. Prepare artifacts, patches and instructions only.

## Status

| Milestone | State | Branch / PR | Blocked by |
|---|---|---|---|
| M0 Baseline | Not started | — | D3 (PR #35 merge or maintainer agreement) |
| M1 Buoy chart fix | Not started | — | — (can start now) |
| M2 widget5 → shared app (Cook Islands profile) | Not started | — | D2, D3, D4 |
| M3 Niue on the shared app | Not started | — | M2, D2 |
| M4 Tuvalu on the shared app | Not started | — | M2, D1 |

## Current state (snapshot 2026-12-22)

### Repositories and refs
- `upstream` = `anujdivesh/ocean-plugin`, the original project and source of production. `upstream/main` was at `87f2bc5` on 2026-12-22.
- `origin` = `kishkumar96/ocean-plugin`, the user's fork. `origin/main` was at `a4560e4`.
- **Baseline branch:** `fix/widget5-threshold-auth` at `1ab74be`. It contains all of `upstream/main` (merged 2026-12-22) plus the newer widget5 stack: threshold-save login, react-router 7, the below-threshold inundation work and widget5 CI. It is open as **upstream PR #35** (https://github.com/anujdivesh/ocean-plugin/pull/35) and was **not merged** as of 2026-12-22.
- This document was added on branch `plan/country-consolidation`, created from the fork's `main` (`a4560e4`), so its PR contains only documentation. Implementation work still starts from the baseline branch above.
- The newest widget11 work is on `origin/fix/widget11-tuvalu-header-time` (`d4a1a77`, fork PR #56), one commit ahead of the baseline.
- Tests at the baseline: widget1 286/286, widget5 753/753, widget11 177/177. With `CI=true`, the widget5 build passes. The widget1 build fails only on bundle-size warnings, which `CI=true` turns into errors.

### The three widgets
| | widget1 (Niue) | widget5 (Cook Islands) | widget11 (Tuvalu) |
|---|---|---|---|
| URL path | `/widget1` | `/widget5` | `/widget11` |
| Map / data | MapLibre 5 + deck.gl; Zarr + WMS | MapLibre 6 + deck.gl; Zarr + WMS + GeoServer | Leaflet only; THREDDS WMS, no Zarr |
| Backend API prefix | `/niue/...` | `/cok/...` | none (direct THREDDS, `final.json`) |
| Login in code at baseline | off (`App.jsx`: "AUTHENTICATION COMMENTED OUT") | on (`AuthGate`, added by PR #35) | on (inline in `App.jsx`) |
| Login in production (`upstream/main`) | off | **off** ("Authentication is temporarily disabled for widget 5") | on |
| Tests | 18 suites / 286 | 69 / 753 | 7 / 177 |

**Products by country:**
- **All three:** wave, wind and SST layers; time slider and playback; point time series and tables; buoy observations; wave particles and direction arrows; dark mode.
- **Niue + Cook Islands:** sea level; SFINCS inundation raster; inundation risk points; threshold editor; vessel suitability, both preset vessels and a custom envelope; route forecast and scenario comparison; landing areas; PDF export; local/UTC time.
- **Cook Islands only:** saving thresholds to the server; harbour conditions and limits; RiskScape impact (behind `REACT_APP_ENABLE_IMPACT`); shareable app-state links; several islands with zoom to each; 3D terrain.
- **Niue only:**
  - currents (CROCO), with a depth selector, depth profile, T-S diagram and current particles (`components/currents/*`, `lib/CurrentsParticleOverlay.js`, `lib/crocoPointData.js`)
  - depth-resolved (4-D) Zarr reads (`lib/ZarrOverlay.js`, `depthLevels` in `hooks/useZarrMap.js`)
  - per-frame fetch cancellation during playback (`_frameAbortController` in `ZarrOverlay`/`UgridOverlay`)
  - swell source arcs (`lib/SwellSourceArcOverlay.js`)
  - sea-level time series (`hooks/useSeaLevelTimeseries.js`)
  - user guide (`components/UserGuide.jsx`)
- **Tuvalu:** nine atolls, each with its own THREDDS dataset (`config/TuvaluConfig.js`); inundation points from `.../TUV/final.json` (`services/InundationPointsService.js`).

### Facts the plan depends on
- **The backend already uses the same paths for each country:** `/cok/suitability/{point/timeseries,route,area/timeseries,summary}` and `/niue/suitability/{...}`, plus `/cok/inundation/...`, `/niue/inundation/...` and so on. The country code can be one setting.
- **The portal's login check already handles countries.** `utils/tokenValidator.js` reads `?country=` and validates it against the middleware: `https://ocean-middleware.spc.int/middleware/api/widget/<id>/`.
- **The `src/shared/` folders are empty.** All three widgets have the same `src/shared/` tree (`config/CountryConfig.ts`, `config/countryConfigs.ts`, `components/controls/LayerController.jsx` and others), and every file in it is 0 bytes. It is an abandoned earlier attempt; delete it or replace it, but don't build on it.
- **Country details are written directly into the code** in about 69 files in widget1, 79 in widget5 and 27 in widget11 (case-insensitive search for country and island names, excluding tests).
- **Copied code has drifted.** `utils/tokenValidator.js` differs in all three widgets. `components/TokenError.jsx` is the same in widget5 and widget11 but differs in widget1.
- **Suitability is implemented twice:** `CookIslandsSuitabilityDynamicOverlay` (widget5) and `NiueSuitabilityDynamicOverlay` + `NiueSuitabilityController` (widget1). They are probably near-duplicates, because widget1's version was copied "for parity with widget5" (`caf25ea`). Compare the two before deciding to keep both.
- **Vessel thresholds** are generated at build time from the pipeline's `vessel_suitability_rules.yaml` by `scripts/sync_vessel_thresholds.py`, into each widget's `src/lib/vesselThresholds.generated.json`. They are not fetched from the backend at runtime.
- **`localStorage` keys are shared between widgets.** The widgets are probably served from the same domain under different paths, so keys such as `theme`, `ui`, `legend`, `colorPalette` and `auth_token` are shared. Some widget5 keys already carry a prefix (`cok.*`, `cokSuitDebugTiming`).
- **The buoy chart bug in widget5** (`pages/BottomBuoyOffCanvas.jsx`):
  - The model traces use `hs_p1/tp_p1/dirp_p1`, which covers spectral partition 1 only. It drops to 0 whenever that partition is empty.
  - The latest run is requested from `end − 7.5 days`, which leaves a gap of about 24 h.
  - `LATEST_CAPABILITY_URL` and `PREVIOUS_CAPABILITY_URL` (lines 24–25) are identical: `.../hourly/COK/SWAN_UGRID.nc`.
  - widget1 fixed the same chart in `fad9703` by switching to `hs/tpeak/dirm` and requesting the latest run's full range.
- **Docker / nginx:** `docker-compose.yml` builds `./plugin/widget1`, `./plugin/widget5` and `./plugin/widget11` separately. Each has an nginx site config in `nginx/sites/`. Each `package.json` has `"homepage": "/widgetN"`.

## Open decisions

The plan doesn't settle these. Record each answer here with a date and who decided.

| ID | Decision | Owner | Status |
|---|---|---|---|
| D1 | Will Tuvalu move to Zarr (backend conversion job + `/tuv` API), or does the shared app get a permanent WMS adapter? Who does the backend work, and when? | Backend owner + user | Open |
| D2 | Login policy for each country. Is Niue meant to be public, or was turning login off a temporary workaround? Should Cook Islands production require login (it doesn't until PR #35 merges)? | Portal owner / user | Open |
| D3 | The baseline sits on unmerged PR #35. Wait for it to merge, or agree with the upstream maintainer to build on it? | User + upstream maintainer | Open |
| D4 | Agree with the upstream maintainer on a short freeze on widget5, or a rule that new widget5 work goes through the country profile, while M2 is in progress | User + upstream maintainer | Open |
| D5 | Does this plan finish when Cook Islands and Niue are on the shared app (Tuvalu following when data is ready), or only when Tuvalu also reads Zarr? | User | Open (see amendment A1) |
| D6 | Approve or reject review amendments A1–A6 below | User | Open |

## Plan

### Summary
Build the shared app from widget5, migrate Niue's additional capabilities, and convert Tuvalu's forecast outputs to Zarr. Keep `/widget5`, `/widget1` and `/widget11` working with their existing country access policies.

Deliver this through independently reviewable milestones. Release the buoy fix first, then migrate Cook Islands, Niue and Tuvalu in that order.

### M0. Establish the baseline
- [ ] Start in an isolated checkout from `fix/widget5-threshold-auth`. Record its commit here.
- [ ] Bring in any upstream fixes made since the baseline.
- [ ] Keep the user's divergent local `main` and its untracked files untouched.
- [ ] Record the baseline before refactoring:
  - test results per widget;
  - `CI=true` build results;
  - browser screenshots of each widget (login behaviour, map bounds, layers, playback, clicked-point charts, tables).

### M1. Fix the buoy chart (widget5; can ship before everything else)
- [ ] Check the live Cook Islands dataset metadata (`.../hourly/COK/SWAN_UGRID.nc` GetCapabilities and the variable attributes) for total significant wave height, peak period and mean direction. Use `hs/tpeak/dirm` only after confirming their meaning, units and direction convention. Record what you find here.
- [ ] Fix every model trace and availability check in `plugin/widget5/src/pages/BottomBuoyOffCanvas.jsx`, labels included. Keep missing values as gaps, not zeros.
- [ ] Replace the `end − 7.5 days` calculation with the start of the latest run as the server reports it. Merge samples by timestamp, and prefer the latest run where runs overlap.
- [ ] The "latest" and "previous" URLs are identical. Request that source once, unless a separate archived run is confirmed to exist. Never invent historical coverage.
- [ ] Tests:
  - the total-sea variable mapping;
  - missing variables;
  - identical run URLs;
  - overlap precedence;
  - real forecast gaps stay gaps.
- Reference: widget1 commit `fad9703`. Port the logic only; the Cook Islands variable names must be confirmed first.

### M2. Turn widget5 into the shared app (Cook Islands profile only, no visible change)
- [ ] Keep `plugin/widget5` as the canonical source during migration. Don't move directories in the same change as functional work.
- [ ] Add country profiles for `cok`, `niue` and `tuv`. Each profile holds:
  - branding and time zone;
  - island IDs and map bounds;
  - asset paths and the backend prefix;
  - login settings;
  - supported products.
- [ ] Choose the profile at build time with `REACT_APP_COUNTRY`, and use `PUBLIC_URL` for each existing widget path.
  - Default local development to Cook Islands.
  - Reject unknown country values.
- [ ] Provide the selected profile through React context. Pass the configuration services and map overlays need explicitly.
- [ ] Move country-specific endpoints, thresholds, text and geographic settings out of shared components. Keep the generated vessel thresholds (see the facts above) and verified raster bounds.
- [ ] Keep Cook Islands and Tuvalu login requirements and Niue's public viewing, subject to **D2**. Keep permission to save (writes) separate from permission to view.
- [ ] Keep country-specific feature modules where behaviour differs. Share infrastructure, but don't force harbour, suitability or inundation products on countries that don't provide them.
- [ ] Delete the empty `src/shared/` stubs, or replace them with real code.
- Acceptance:
  - widget5's existing tests pass with the `cok` profile;
  - browser checks match the M0 screenshots;
  - nothing country-specific is left in shared components (search for country and island names; exceptions documented).

### M3. Niue on the shared app
- [ ] Port currents and depth from the commits that include `b6aaa90` and `eb6844b`, plus later fixes that apply. Port selected changes, not whole widget files.
- [ ] Extend the shared Zarr reader to handle both surface and depth-resolved arrays, using named dimensions and dataset coordinates. Keep depth units and sign conventions.
- [ ] Add:
  - the currents panel;
  - depth selector;
  - particle overlay;
  - point details;
  - depth profile;
  - T-S diagram;
  - time series.
- [ ] Make dataset, variable, time and depth part of each frame's cache key. Cancel superseded frame requests, and don't let late responses replace the current selection.
- [ ] Port swell source arcs, the sea-level time series and the user guide. Replace Niue-specific service assumptions with endpoints taken from the profile.
- [ ] Enable each product only where the country profile and the backend both support it. Cook Islands currents stay off until a verified dataset exists.
- [ ] Merge the two suitability implementations where they match, and keep only real differences per country (amendment A5).
- [ ] Point `/widget1` at the shared build with `REACT_APP_COUNTRY=niue`. Keep the widget1 source until the shared app passes acceptance.
- Acceptance:
  - all Niue features listed under Current state work under `/widget1`;
  - tests cover surface and 4-D Zarr reads, depth changes during playback, superseded requests, layer teardown and rejection of stale responses.

### M4. Tuvalu on the shared app (depends on D1)
- [ ] Inventory the full-domain product and the nine atoll NetCDF products: grids, variable metadata, forecast times, and the existing inundation point and image outputs.
- [ ] Add a repeatable NetCDF-to-Zarr conversion job to the existing forecast publishing pipeline.
  - Keep native grids, fill values, units and coordinates.
  - Don't regrid in this migration.
- [ ] Publish each forecast run atomically: expose it only after conversion and validation succeed. If conversion fails, keep the last successful run.
- [ ] Extend the existing Zarr API with `/tuv` status and point time series, following the Cook Islands/Niue response conventions. Add explicit atoll selection to Tuvalu requests.
- [ ] Serve forecast fields through the same raster or mesh overlay paths as the shared app. Extend the reader only where Tuvalu's verified grid requires it.
- [ ] Convert the `final.json` inundation points to GeoJSON, keeping point IDs, risk categories and forecast image links. Keep these separate from inundation rasters.
- [ ] Replace the Leaflet-specific Tuvalu configuration with plain geographic data. Keep:
  - all nine atoll selections;
  - existing display-name/dataset-name aliases;
  - buoy observations, tables, direction arrows and particles.
- [ ] Package backend changes as staged patches, with instructions for the conversion job, for the backend owner to deploy.
- [ ] Bring in widget11's newer work from `origin/fix/widget11-tuvalu-header-time` (Tuvalu branding, TVT/UTC times).
- Acceptance:
  - converted data matches the source NetCDF at representative points and times for every atoll: coordinates, masks, units, directions and missing values;
  - a failed publish keeps the previous run;
  - all widget11 features listed above work under `/widget11`.

## Interfaces and compatibility
- **Country profile:**
  - stable country and island IDs;
  - backend prefix and access policy;
  - product definitions and data-source metadata.
  - A product is available only when the profile supports it and the backend status confirms it.
- **Dataset metadata:**
  - run, grid type, variables, dimensions and coordinates;
  - units, missing values, and the times and depths available.
  - Keep each country's variable mapping at the data boundary.
- **Tuvalu API:** reuse the existing conventions for status and time series. Add atoll identification without changing existing Cook Islands/Niue callers.
- **Portal compatibility:** keep existing portal URLs and query parameters.
- **Saved browser state:** namespace it by country so selections and thresholds can't leak between profiles. The exception is `auth_token`, the portal login, which should stay shared (amendment A4).
- **Deployment artifacts:** build three from the same source, and update Docker build contexts, public asset paths and CI to match.

## Validation and rollout
- **Before refactoring:** record the baseline tests and browser screenshots.
- **Each milestone:** run the relevant tests, the required ESLint checks and the production build. Run PDF smoke tests (`npm run test:pdf` in widget5) whenever reports or their inputs change.
- **Browser acceptance for all three profiles:**
  - login behaviour and map bounds;
  - layers and playback;
  - clicked-point charts and tables;
  - the features each country supports.
  - Check that assets load and reloads work under each existing URL.
- **Releases:** prepare them country by country.
  - Keep each previous artifact available for rollback.
  - Keep the widget1 and widget11 source until their replacement passes acceptance and deployment checks.
- **Operations:** record dataset/run identity, publishing failures and per-product availability in the backend status and operational logs. Deployment remains a step for the user or the backend owner.

## Assumptions and completion criteria
- All three countries are included. Tuvalu moves to Zarr rather than keeping a permanent WMS adapter (pending **D1**).
- Existing access policies stay the same (pending **D2**: they differ between code and production today).
- Live dataset metadata and the deployed backend are the source of truth. Missing products show as unavailable; they are never replaced with unrelated variables or zero values.
- The plan is complete when:
  - one maintained frontend source serves all three existing URLs;
  - Niue keeps its currents and depth features;
  - Tuvalu's shared app reads validated Zarr forecasts for all nine atolls.
  - The scope may be narrowed by **D5** / **A1**.

## Proposed amendments from review (pending D6)

These came out of the 2026-12-22 review and haven't been approved yet. Don't apply them until D6 records a decision.

- **A1 — Tuvalu's backend work should not decide when the frontend plan is done.**
  - M4's conversion job, publishing and `/tuv` API live outside this repo and are owned by the backend owner.
  - Proposal: the frontend plan is done when Cook Islands and Niue run on the shared app and a Tuvalu profile exists, switched on once `/tuv` data is available.
  - widget11 stays live until then.
- **A2 — Confirm access policies before encoding them.** See D2: production widget5 has login off, and widget1's login was commented out, not formally decided.
- **A3 — Coordinate with upstream.** M2 touches about 79 widget5 files while the upstream maintainer commits to widget5 directly. Settle D3 and D4 before M2 starts.
- **A4 — Load each product only when used.**
  - Load products with lazy `import()`, so each country's build downloads only what its profile turns on (currents, impact, deck.gl, PDF).
  - widget1's `CI=true` build already fails on bundle size.
  - Keep `auth_token` shared when namespacing `localStorage`.
- **A5 — Merge duplicated suitability code.**
  - Compare `CookIslandsSuitabilityDynamicOverlay` with `NiueSuitabilityDynamicOverlay`/`NiueSuitabilityController`.
  - Keep one implementation with per-country settings unless the comparison shows real differences in behaviour.
  - Decide each country's vessel-threshold file (`scripts/sync_vessel_thresholds.py`).
- **A6 — CI and ownership.**
  - Run CI as a matrix that builds and tests all three profiles. widget5's tests assume Cook Islands and will need a profile chosen explicitly.
  - Name an owner and a rough size for each milestone: M1–M2 the fork owner, M3 moderate, M4 dependent on the backend team.

## Progress log

Newest first. Format: `YYYY-MM-DD — who/agent — milestone/task — branch@commit — how it was checked — notes`.

- 2026-12-22 — Claude Code — plan written from the user's draft plus a code review. Baseline `fix/widget5-threshold-auth@1ab74be` (upstream PR #35, open). No implementation started.
