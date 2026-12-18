# Store Doctor — Implementation Plan


## Context

Store Doctor v1: a free, unofficial Next.js tool where Stan creators paste their store details, get a scored audit with copy-ready rewrites, and see what fixes are worth in a revenue calculator. Scope comes from `Store Doctor — PRD.md`; how it is built comes from `DECISIONS.md` (binding). Work goes one phase (= one PRD build day) at a time, with a check-in after each one.

**Repo state (checked Dec 16, 2026):** greenfield. The folder holds only the PRD, `DECISIONS.md` and `terms-of-service.pdf`: no `package.json`, no code, and **not a git repo**. Every path below is new. Phase 1 creates the scaffold.

---

## 1. Requirement ledger

Status: **F1 done** (Phase 1), **F3 done** (Phase 2), both Dec 16, 2026. **F6 done** (Phase 5), Dec 17, 2026. **F7, F8 done** (Day 6) and **F9 done** (Day 7), Dec 18, 2026. Everything else **Not started**.

| ID | Pri | Acceptance criteria | Phase |
|---|---|---|---|
| F1 | P0 | `StoreInput` Zod schema in `lib/schema.ts` matches DECISIONS §3 caps exactly (bio ≤500, headline ≤150, 1–10 products, title ≤100, desc ≤1500, price ≥0, type enum). The form shows field-level errors, and all 5–6 fixtures parse. | 1 |
| F2 | P1 | Paste box pre-fills the form, and the user can still edit every field. **Cut #1.** | 10 (if time) |
| F3 | P0 | `lib/rules.ts` is pure, with no server imports. It flags zero price, short description, no CTA, too many products and duplicate titles. Each issue is an `Issue` with `source:'rule'`, a quote and a rewrite. Unit-tested per rule. | 2 |
| F4 | P0 | `/api/audit` returns a Zod-valid `AuditResult` with scores 0–100 for clarity, pricing, offer, cta and overall. Invalid JSON gets one retry, then a degraded result. | 3–4 |
| F5 | P0 | Every issue has a severity, a one-line reason, a `quote` taken from the input and a rewrite. AI issues whose quote isn't a substring of the input are dropped. | 3–4 |
| F6 | P0 | Results page shows overall and category scores, issues sorted high→low, a copy button per rewrite, a degraded banner and the AI-output disclaimer. Reads from `sessionStorage` on refresh. | 5 |
| F7 | P0 | Calculator inputs: followers, ctrPct, conversionPct, price, planCost. Validated ≥0, and percentages ≤100. | 6–7 |
| F8 | P0 | `lib/calc.ts` gives revenue, net, and low/expected/high with factors 0.75/1.25 on CTR and conversion. Unit-tested, and the formula is shown in the UI. Every output is labelled as an estimate. | 6–7 |
| F9 | P1 | A slider for each input, updating live. **Cut #3.** | 6–7 |
| F10 | P0 | An issue with a `suggestion` shows "Apply to calculator". The before/after net delta appears in dollars. Bundles apply too. **Never cut.** | 8 |
| F11 | P1 | `/api/og?score&delta` returns a PNG for integer params only (400 otherwise), with no store text. The X preview works. **Cut #2.** | 9 |
| F12 | P0 | Landing page has the pitch, the privacy note and a not-affiliated disclaimer. Footer disclaimer on every page. `/privacy` page per DECISIONS §10. | 9 |
| NFR | — | No Stan domains anywhere. Redis rate limit (5/h, 20/day per IP) plus a global 300/day cap. 32 KB body cap. Origin check. No input logging. WCAG AA. | 9–10 |

---

## 2. Dependency & decision gates

| Phase | Unblocked by | Still needed before starting |
|---|---|---|
| 1 Scaffold + schema | DECISIONS §3 (data model), PRD stack, toolchain (resolved) | DECISIONS.md amendments written |
| 2 Rules | §3 `Issue`, §4 (rules shared with the browser), Q1–Q4 | — |
| 3–4 LLM audit | §2 (degraded path), §7 (Haiku 5.5, `AUDIT_MODEL`), Q5 | `ANTHROPIC_API_KEY` in `.env.local` |
| 5 Results | §3 (sessionStorage), §9 row 6 (AI disclaimer) | — |
| 6–7 Calculator | §8 (formula, ±25%), Q6 | — |
| 8 Link | §3 `suggestion`, Q6 | — |
| 9 OG/landing/limits | §4 (`/api/og`), §6 (limits), §9 (branding), §10 (privacy), Q7–Q9, Q11 | Upstash Redis provisioned (`UPSTASH_REDIS_REST_URL/TOKEN`, `IP_SALT`) |
| 10 Deploy | — | Vercel project, env vars, provider budget limit set (§6.5). Re-read ToS (§9) |

### Conflicts and ambiguities (resolved Dec 16, 2026)

| # | Question | Decision |
|---|---|---|
| Q1 | $0 price (F3). The schema requires a price, so "missing" can't happen. | Flag $0 as `low`. Flag it as `high` only if **every** product is $0. |
| Q2 | Minimum description length (F3) | **80 chars**, measured after trim |
| Q3 | "No clear CTA" rule (F3) | Store-level verb list `get\|grab\|join\|book\|download\|start\|enroll\|buy\|claim` (word-boundary, case-insensitive) over the headline and all descriptions. None found → one issue. |
| Q4 | Too many products (F3) | **More than 6** products |
| Q5 | Timeout vs. retry | **15s total budget** for both attempts. The retry runs only if time remains; otherwise the result is degraded. |
| Q6 | Calculator price | One offer, defaulting to the **highest-priced product**. A price or bundle suggestion replaces `price`, and the delta is computed against the current inputs. |
| Q7 | X link preview | **Add `/share?score&delta`** (integers only). Its `og:image` points to `/api/og`. |
| Q8 | Success metrics | **Vercel Web Analytics**: cookieless page views + events `audit_completed`, `apply_to_calculator`, `share_clicked`, carrying no store text. One line goes in `/privacy`. |
| Q9 | Page title | `<title>` and the OG headline = **"Store Doctor"**. The full tagline goes only in body text and the footer. |
| Q10 | Day 1 ToS post | **Quote the §3a sentence and link the public ToS.** No screenshot. |
| Q11 | Global daily cap | `AUDIT_DAILY_CAP` env var, **default 300** |
| — | Toolchain | **npm + Vitest + ESLint**, and `git init` in Phase 1 (one commit per day) |

**Amendments to DECISIONS.md** (Q5, Q7, Q8, Q11 extend the recorded design, so they're written down before Phase 1): §2 timeout wording, §4 `/share` row, §6.4 `AUDIT_DAILY_CAP`, §10 analytics line. The PRD's open question "Numeric targets for the success metrics" and the start date stay open.

---

## 3. Ordered phases

Each phase ends in a demo and a check-in. No phase begins until the previous one's verification passes.

### Phase 1 — Scaffold, schema, form, fixtures (Day 1 · F1)
- `git init`. `create-next-app` with npm (App Router, TS, Tailwind, ESLint), then add `zod` and `vitest`. `<title>` = "Store Doctor" (Q9).
- `lib/schema.ts`: `StoreInput`, `Product`, `Issue`, `AuditResult`, `CalcInput`, exactly per §3, with inferred types exported.
- `fixtures/stores/*.json`: 5–6 hand-written stores covering a strong store, $0 prices, thin descriptions, 10 products, duplicate titles, and no CTA. **None copied from real Stan stores.**
- `app/audit/page.tsx` + `components/StoreForm.tsx`: labelled inputs, add/remove products (1–10), Zod errors shown inline.
- Edge cases: 0 products, 11 products, emoji/multibyte length, negative or NaN price, whitespace-only fields (`.trim()`).
- **CI (DECISIONS §11):** `package.json` scripts `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `check:stan` (`! grep -rniE 'stan\.(store|me)|stanwith|stan\.com' app lib components fixtures`). `.nvmrc` with the current Node LTS. `.github/workflows/ci.yml`: checkout → `setup-node` (`node-version-file: .nvmrc`, `cache: npm`) → `npm ci` → lint → typecheck → test → check:stan → build, on `pull_request` and push to `main`, with `concurrency` cancel-in-progress and a 10-minute timeout. Create a public GitHub repo (DECISIONS §11), push, and protect `main` (require `CI / check` + a PR). From then on each day is one PR.
- **Demo:** fill in the form, submit, and see the validated JSON in the console.
- **Done Dec 16, 2026. Deviations:** Next 16.5 + Zod 4 + Vitest 5. `@types/node` bumped to ^24 (Vitest peer dep, matches `.nvmrc` 24). `typecheck` runs `next typegen` first, because `.next/types` is gitignored and CI starts clean. The template's dark-mode CSS was removed (it failed AA contrast) until the Phase 9 palette. Text caps count code points (an emoji = 1). Empty descriptions are allowed (the Phase 2 rule flags them), and titles are required. GitHub repo + branch protection still to do.

### Phase 2 — Rule checks + rule score (Day 2 · F3)
- Thresholds (Q1–Q4): $0 → low, all $0 → high. Description < 80 chars after trim. CTA verb list, checked across the whole store. More than 6 products.
- `lib/rules.ts`: `runRules(input): Issue[]` and `ruleScores(issues): AuditResult['scores']` (used for the degraded path). No server imports.
- `lib/rules.test.ts`: one test per rule, plus a check over every fixture.
- Run rules client-side on form submit to get instant results.
- Edge cases: duplicate titles compared case- and whitespace-insensitively, and a store with zero issues.
- **Demo:** submit a fixture and see rule issues instantly.
- **Done Dec 16, 2026.** Categories: $0 → pricing, short description → clarity, no CTA → cta, too many products and duplicate titles → offer. An empty description is `high`, a short one `medium`. `ruleScores` = 100 per category minus 30/15/5 per high/medium/low issue (floor 0), overall = their mean. Rule issues carry no `suggestion`. The form shows a plain issue list until Phase 5.

### Phase 3–4 — LLM audit route (Days 3–4 · F4, F5)
- `app/api/audit/route.ts`: body ≤32 KB → Zod parse (400 with issues) → rules → Anthropic call (`@anthropic-ai/sdk`, model `process.env.AUDIT_MODEL`, JSON schema from `z.toJSONSchema(AuditResult)`) → Zod validate → one retry → merge with rule issues → `AuditResult`.
- `lib/audit.ts`: prompt + call. Quotes are checked against the input, and fabricated quotes are dropped.
- Failure → `{ scores: ruleScores, issues: ruleIssues, degraded: true }` (§2).
- Never `console.log` the body. `try/catch` logs only the error type.
- Tune the prompt against every fixture, then save before/after samples for the X post.
- One `AbortController` with a 15s deadline shared by both attempts (Q5). The retry runs only if more than about 5s remain.
- Edge cases: scores out of range, empty `issues`, `suggestion.productIndex` out of bounds (drop it).
- **Demo:** `curl` a fixture and get specific, quoted rewrites back. Kill the key and get `degraded:true`.

### Phase 5 — Results page (Day 5 · F6)
- `app/results/page.tsx`, `components/ScoreCard.tsx`, `components/IssueList.tsx`.
- Progress state during the fetch. Results are saved to `sessionStorage`, so a refresh doesn't re-audit. A direct visit with no data redirects to `/audit`.
- Copy button (`navigator.clipboard`) with an aria-live confirmation. Degraded banner. AI-output disclaimer.
- **Demo:** the end-to-end audit flow, with a refresh that keeps the results.
- **Done Dec 17, 2026.** `lib/session.ts` holds the shared `requestAudit` (used by the form and the results page's retry), plus the sessionStorage read/write, validated with Zod so stale data redirects to `/audit`. A network error, a 5xx or an invalid response builds a degraded rule-only result in the browser (§2). A 429 shows a wait message on the form. The degraded banner has a "Try again" button that re-runs the saved input, so nobody has to retype their store. The results page reads storage with `useSyncExternalStore` (no hydration mismatch).

### Phase 6–7 — Calculator (Days 6–7 · F7, F8, F9)
- `lib/calc.ts`: `project(input) → { revenue, net, low, expected, high }`, pure. `lib/calc.test.ts` covers the known values, the 0.5625×/1.5625× bounds, zero inputs and a negative net.
- `app/calculator/page.tsx` + `components/Calculator.tsx`: number inputs with sliders (P1), the formula shown, and the "estimate" label.
- Edge cases: percentages over 100, empty fields, very large followers counts (format with `Intl.NumberFormat`).
- **Demo:** change inputs and watch the scenarios update.
- **Day 6 done Dec 18, 2026 (F7, F8).** `project()` returns `{ low, expected, high }`, each `{ revenue, net }`, instead of the flat shape above. Scaled rates are capped at 100% (a 90% CTR × 1.25 stays 100%). Estimates update live as you type, with no submit. An empty field shows a "fill in all five" prompt, not an error. Figures are labelled monthly.
- **Day 7 done Dec 18, 2026 (F9).** Each number box has a range slider bound to the same value. Sliders cover typical ranges only (followers 0–100k, CTR and conversion 0–20%, price $0–500, plan $0–100), and the box still takes any valid value, which pins the slider at its end.

### Phase 8 — Audit → calculator link (Day 8 · F10)
- The calculator's `price` defaults to the highest-priced product. A price or bundle suggestion replaces it (Q6).
- Results pass `suggestion` to the calculator (via `sessionStorage` or query state, never a server). The calculator shows the before/after net and the delta.
- Edge case: no baseline numbers entered yet. Prompt for followers/CTR/conversion first, and keep the suggestion pending.
- **Demo:** "This fix is worth $X a month."

### Phase 9 — Share card, landing, privacy, rate limits (Day 9 · F11, F12, NFR)
- `app/api/og/route.tsx` (`next/og`): integer-only params, 400 otherwise, `Cache-Control: public, immutable`. Plus `app/share/page.tsx` (Q7), whose `generateMetadata` sets `og:image`/`twitter:image` to `/api/og` with the same validated ints. The OG headline is "Store Doctor" only.
- `@vercel/analytics`: `<Analytics />` in the layout, plus `track('audit_completed' | 'apply_to_calculator' | 'share_clicked')` with no store text (Q8). Add the analytics line to `/privacy`.
- `app/page.tsx` (landing), `app/privacy/page.tsx`, a footer disclaimer in `app/layout.tsx`. Own palette and fonts (§9).
- `lib/ratelimit.ts`: `@upstash/ratelimit` + `@upstash/redis`. Key `rl:{sha256(ip+IP_SALT)}` with 5/h and 20/day. Global `audits:{YYYY-MM-DD}` uses `INCR` + `EXPIRE 172800`, with the cap from `AUDIT_DAILY_CAP` (default 300, Q11). Over the cap → rule-only, `degraded:true`. Redis error → fail open (§2).
- Origin/same-site check → 403. 429 with `Retry-After`.
- **Demo:** the 6th request in an hour gets 429. An OG image renders, and the landing page reads clean.

### Phase 10 — Polish, a11y, deploy (Day 10)
- Keyboard pass, labels, contrast check (axe in DevTools/Lighthouse). F2 only if time is left.
- Import the GitHub repo into Vercel (Git integration: PR → preview, merge to `main` → production; DECISIONS §11). Set env vars `ANTHROPIC_API_KEY`, `AUDIT_MODEL`, `UPSTASH_*`, `IP_SALT`, `AUDIT_DAILY_CAP` for Production, and the same names for Preview with a lower `AUDIT_DAILY_CAP`. Enable Web Analytics on the project. Set the provider budget limit. Re-read the ToS.
- **Demo:** a production URL, plus the launch thread.

---

## 4. Verification commands

Run in every phase (once Phase 1 adds the scripts). CI runs these same commands on every PR:

```sh
npm run lint
npx tsc --noEmit
npx vitest run
npm run build
# compliance: must print nothing
grep -rniE "stan\.(store|me)|stanwith|stan\.com" app lib components fixtures
```

Per phase, in addition:

| Phase | Extra check |
|---|---|
| 1 | `npx vitest run lib/schema` (fixtures parse, the boundary cases 0/11 products and 501-char bio fail) |
| 2 | `npx vitest run lib/rules` |
| 3–4 | `npm run dev`, then `curl -s -X POST localhost:3000/api/audit -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' -d @fixtures/stores/<name>.json \| jq '.degraded, .scores'`. Repeat with a bad key → `true`. Bad origin → 403. A >32 KB body → 400/413. `grep -rn "console.log" app/api lib` must show no input logging |
| 5 | Manual: audit → results → refresh keeps the data. Copy works with keyboard only |
| 6–7 | `npx vitest run lib/calc` |
| 8 | Manual: apply a price and a bundle suggestion, and check the delta by hand against the formula |
| 9 | `curl -I 'localhost:3000/api/og?score=80&delta=120'` → 200 image/png. `?score=abc` → 400. `curl -s 'localhost:3000/share?score=80&delta=120' \| grep 'og:image'` shows the `/api/og` URL. Run the audit `curl` 6× → the 6th gives 429 + `Retry-After` |
| 10 | Lighthouse a11y ≥ 95 on `/`, `/audit`, `/results`, `/calculator`. `npm run build` is clean, then a smoke test of the prod URL with the curl above |
