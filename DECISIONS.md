# Store Doctor — Decisions

Dec 16, 2026. System design for v1, settled before day 1. Each item records what was chosen and why. The PRD is the source for scope; this file is the source for how it's built.

## 1. Scale and load

- **Design target:** ~2,000 audits in the first 2 weeks, a peak of about 1 audit/sec.
- **Read:write ratio:** there are no persistent business writes. Each audit costs 2 Redis `INCR`s (per-IP counter, daily counter) and one LLM call, so it's compute-bound rather than read- or write-bound. Pages and OG images are read-heavy and served from the CDN.
- **Bottleneck:** LLM latency and cost. Nothing else needs scaling at this load.

## 2. Consistency and availability

- There's no shared business state, so there's nothing that needs strong consistency. The app favors **availability**.
- **LLM failure** (outage, >15s total budget across both attempts — the retry only runs if time remains (added Dec 16, 2026) — or invalid JSON after one retry) → return the rule-check results with a rule-based score and `degraded: true`. The UI shows "AI critique unavailable, try again." Creators always get something useful.
- **Rule-only scores start at 70 per category, not 100** (added Dec 17, 2026). Rules catch only a few problems, so passing them shows a store is solid but not that it's great. Starting at 100 let a degraded audit outscore the real one (93 vs 70 on the no-CTA fixture). Scores of 85+ need the AI critique.
- **Redis failure** → **fail open** (skip the rate limit). The provider-side budget limit is the backstop. Counters are eventually consistent, and an occasional over-count is acceptable.

## 3. Data model (all ephemeral, Zod schemas in `lib/schema.ts`)

```ts
StoreInput   { bio: string ≤500, headline: string ≤150, products: Product[1..10] }
Product      { title: string ≤100, description: string ≤1500, price: number ≥0, type: 'digital'|'course'|'coaching'|'membership'|'other' }

Issue        { source: 'rule'|'ai', category: 'clarity'|'pricing'|'offer'|'cta',
               severity: 'high'|'medium'|'low', quote: string, reason: string, rewrite: string,
               suggestion?: { kind: 'price', productIndex: number, price: number }
                          | { kind: 'bundle', productIndexes: number[], price: number } }
AuditResult  { scores: { clarity, pricing, offer, cta, overall: 0..100 }, issues: Issue[], degraded: boolean }

CalcInput    { followers, ctrPct, conversionPct, price, planCost }   // browser only
```

- `suggestion` is the F10 hook: "Apply to calculator" reads it directly.
- **Server-side state** is limited to these two Redis keys, and neither holds store text:
  - `rl:{sha256(ip + salt)}`: a sliding window, managed by `@upstash/ratelimit`
  - `audits:{YYYY-MM-DD}`: the global daily counter, with a 48h TTL
- **Browser:** the last `StoreInput` and `AuditResult` in `sessionStorage`, so a refresh doesn't trigger a re-audit.

## 4. API design

| Route | Method | In | Out |
| --- | --- | --- | --- |
| `/api/audit` | POST | `StoreInput` (body ≤ 32 KB) | `200 AuditResult` · `400` Zod issues · `403` bad Origin · `429` + `Retry-After` |
| `/api/og` | GET | `?score=0-100&delta=<int>` (numbers only, validated) | PNG, `Cache-Control: public, immutable` |
| `/share` | GET (page) | `?score=0-100&delta=<int>` (numbers only, validated) | HTML whose `og:image`/`twitter:image` point at `/api/og`, so X shows a preview (added Dec 16, 2026) |

- Rule checks live in `lib/rules.ts`, which has no imports from the server. They run in the browser for instant results, and again in `/api/audit` as the trusted copy.
- The calculator lives in `lib/calc.ts` as pure functions with no route.
- Over the daily cap, `/api/audit` returns `200` with `degraded: true` rather than an error.

## 5. Caching

- **No server cache of audits.** Inputs almost never repeat, and the output quotes the creator's text, which would break the privacy promise.
- The CDN caches static pages and `/api/og` images. `sessionStorage` handles refreshes.

## 6. Authorization and abuse

There are no accounts, so all users are anonymous and there's nothing to authorize. The open endpoint is guarded by:

1. Zod validation and per-field caps (worst case is about 16k chars of input)
2. Origin / same-site check on `POST /api/audit`
3. Per-IP limit: 5/hour and 20/day
4. Global daily cap: 300 audits/day, after which the endpoint returns rule-only results. The cap is read from `AUDIT_DAILY_CAP` (default 300), so it can be raised on launch day without a deploy (added Dec 16, 2026)
5. A monthly budget limit set in the LLM provider console

Turnstile was considered and deferred: add it only if scripted abuse shows up.

## 7. LLM

- **Claude Haiku 5.5** (`claude-haiku-5-5`), with the model ID in the `AUDIT_MODEL` env var so it can be swapped after days 3–4 of tuning.
- Structured output is validated against `AuditResult` and retried once.

## 8. Calculator

- `revenue = followers × CTR × conversion × price`, and net = revenue − planCost.
- Low and high scenarios multiply both CTR and conversion by **0.75 / 1.25**, which gives a revenue range of about 0.56× to 1.56× expected.

## 9. Stan Terms of Service compliance

These additions go beyond the PRD (ToS revision of Nov 25, 2025; re-read before launch, because changes take effect 14 days after posting):

| ToS section | Rule | Decision |
| --- | --- | --- |
| 3a | No scraping, data mining or copying of Service Content | No request ever goes to a Stan domain. **No Stan dashboard or store UI in demos or X posts.** |
| 3a (trademarks) | No license to the Stan name or logos | **No "stan" in the domain.** "For Stan creators" appears in plain text only, never in the logo, page title or OG card headline. |
| 2a.IV, 2a.XI | No misrepresented affiliation; no page that could pass as Stan's | **Own visual identity**: Stan's palette, fonts and card layout are not copied. Disclaimer in the footer and on the landing page. |
| 2a.XI | Referral rules | **No Stan referral or affiliate links.** |
| 3e | Submissions to Stan become theirs, free to use without credit | **Contact Stan publicly, after launch.** The work is public and timestamped before any pitch, and there's no pre-launch DM. |
| 6 (mirrored) | AI output may be wrong | AI-output disclaimer on the results page. |

## 10. Store Doctor's own privacy

- A short `/privacy` page that says:
  - store text goes to the LLM provider for one request
  - a hashed IP sits in Redis with a TTL
  - nothing is sold, and nothing is used for training
  - cookieless Vercel Web Analytics counts page views and the events `audit_completed`, `apply_to_calculator` and `share_clicked`, which carry no store text. These measure the PRD success metrics (added Dec 16, 2026)
- **No request-body logging.** Input is never passed to `console.log`, and it's stripped from error reports.
- Not adopted: a separate "estimates only, not a guarantee" label on every dollar figure. The PRD's existing "label outputs as estimates and show the formula" mitigation still applies.

## 11. CI/CD (added Dec 16, 2026)

- **Repo on GitHub, public** (changed from private, Dec 16, 2026). A public repo doubles as the timestamped public record §9 (3e) relies on, and branch protection is free on public repos. Because anyone can read it: no secrets in the repo (`.env*` is gitignored), and fixtures stay hand-written, never real store text. **CI = GitHub Actions**: one workflow (`.github/workflows/ci.yml`) runs on every PR and every push to `main`. It runs lint, typecheck, `vitest run`, the Stan-domain grep and `next build`, which are the same commands as plan.md §4.
- **CD = the Vercel Git integration.** Every PR gets a preview URL, and a merge to `main` deploys production. CI holds no Vercel tokens.
- **Gate:** branch protection on `main` requires the CI check to pass and a PR before merging.
- **No secrets in CI.** Tests never call Anthropic or Upstash, and `next build` passes with no env vars set, so env is read at request time.
- **Previews hit the paid LLM**, so the Preview environment gets a lower `AUDIT_DAILY_CAP` (and a separate Upstash DB if available). Deployment Protection on previews is optional.
- Not adopted for v1: E2E tests, Dependabot, CodeQL, a staging environment.
