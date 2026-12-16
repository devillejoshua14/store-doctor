# Store Doctor — PRD

Dec 5, 2026 · @Joshua

## Overview

Store Doctor is a free, unofficial web tool that audits a Stan creator's store from details the creator enters themselves, then shows what each suggested fix is worth in monthly revenue.

**Problem.** Creators set up a Stan store, then guess at pricing, product copy and offer structure. They get no feedback on why visitors don't buy, and no way to estimate what a change would earn.

**Solution.** Two connected features:

1. **Self-serve audit.** The creator pastes their bio, store headline and products. The tool scores the store and returns specific, copy-ready rewrites.
2. **Earnings calculator.** The creator enters audience and pricing numbers and sees projected monthly revenue. Audit suggestions load into the calculator in one click.

**Why it changed.** The first version fetched a creator's store page from a link. Stan's Terms of Service (Section 3a) prohibit data mining, robots and scraping, so all data now comes from the creator. Nothing is fetched from Stan.

## Goals and success metrics

The project succeeds if it gets Stan's team to notice the work and starts a hiring conversation. Real creators using it is the proof.

**Goals**

- Ship a working, deployed v1 in 10 build days.
- Give creators audit advice specific enough to act on immediately.
- Build in public on X and tag Stan, showing product judgment as well as engineering.

**Non-goals**

- Fetching, scraping or crawling any Stan page, automated or manual.
- Accounts, logins or a database of creator stores.
- Using Stan's logo or presenting the tool as official.
- Analytics on real store traffic (Stan doesn't expose it, and v1 won't ask for it).

**Success metrics** (targets to confirm before launch)

| Metric | Target |
| --- | --- |
| Audits completed in the first 2 weeks | Open question: set a number |
| Audits that click through to the calculator | Open question: set a number |
| Launch thread engagement from Stan staff | At least one reply, quote or DM |
| Share cards posted by creators | Open question: set a number |

## Users and user stories

The primary user is a Stan creator with a live store and a small-to-mid audience who isn't sure why sales are low. The secondary user is someone planning a Stan store who wants to sanity-check pricing before launch.

1. As a creator, I can paste my bio, headline and products without signing up, so trying the tool costs me nothing.
2. As a creator, I get a score per category and a ranked list of issues, so I know what to fix first.
3. As a creator, every issue comes with a rewrite I can copy into my store.
4. As a creator, I can enter my followers, click-through rate, conversion rate, price and plan cost, and see projected monthly revenue.
5. As a creator, I can apply an audit suggestion (a new price or a bundle) to the calculator in one click and see the change in dollars.
6. As a creator, I can download or post a result card to X.
7. As a creator, I can trust that my store details aren't stored or sold.

## Functional requirements

The P0 rows below are the v1 launch scope. P1 rows are the first things cut if the schedule slips.

| ID | Area | Requirement | Priority |
| --- | --- | --- | --- |
| F1 | Input | Form for bio, store headline and 1–10 products (title, description, price, type), validated with a Zod schema | P0 |
| F2 | Input | "Paste everything" text box that pre-fills the form | P1 |
| F3 | Audit | Rule checks: missing or zero price, description under a minimum length, no clear call to action, too many products, duplicate titles | P0 |
| F4 | Audit | LLM critique with structured output: a 0–100 score each for clarity, pricing, offer structure and call to action, plus an overall score | P0 |
| F5 | Audit | Each issue has a severity, a one-line reason and a copy-ready rewrite | P0 |
| F6 | Results | Results page: overall score, category scores, issues ranked by severity, a copy button on each rewrite | P0 |
| F7 | Calculator | Inputs: followers, click-through %, conversion %, price, monthly Stan plan cost (entered by the user) | P0 |
| F8 | Calculator | Output: projected monthly revenue, net after plan cost, and low, expected and high scenarios | P0 |
| F9 | Calculator | Slider for each input, with results updating live | P1 |
| F10 | Link | Price or bundle suggestions carry an "Apply to calculator" action that shows the before-and-after difference in dollars | P0 |
| F11 | Share | Result card image generated with `next/og` (score plus revenue change), downloadable and with a working link preview on X | P1 |
| F12 | Landing | Landing page with a one-line pitch, a privacy note and a not-affiliated-with-Stan disclaimer | P0 |

**Calculator formula**

```latex
\text{revenue} = \text{followers} \times \text{CTR} \times \text{conversion} \times \text{price}
```

Net revenue = revenue − monthly plan cost. The low and high scenarios scale click-through and conversion down and up by a fixed factor (open question: pick the factor).

## Non-functional requirements

- **Compliance with Stan's terms.** No request from the app or its tooling ever goes to a Stan domain. Test data is written by hand or donated by creators. Real stores are never copied (Stan Terms of Service, Section 3a).
- **Branding.** Named "Store Doctor — an unofficial tool for Stan creators." No Stan logo or trademarked artwork. The footer and landing page say the tool isn't affiliated with or endorsed by Stan (Section 3a, trademarks).
- **Privacy.** No accounts and no database of stores. The only server state is rate-limit counters in Redis (a hashed IP with a TTL, never store text). Store details live only in the request and the browser session, and the LLM request is made server-side without logging inputs. The privacy promise is stated on a `/privacy` page (see DECISIONS.md §10).
- **Performance.** Rule checks return instantly. The full audit shows a progress state and finishes in under about 15 seconds.
- **Cost and abuse.** Each IP gets a rate limit on the audit endpoint, and the input size is capped so one request can't run up the LLM bill.
- **Accessibility.** The form and results are keyboard-navigable, labelled, and meet WCAG AA contrast.

## Technical approach

Store Doctor is a single Next.js app on Vercel, written in TypeScript with React to match Stan's stack. There is no database: one API route runs the audit, and the calculator runs entirely in the browser.

*Diagram: Creators type their store in; nothing is fetched from Stan or stored (Store Doctor architecture · browser and server)*

The audit path runs left to right on the server and returns to the results page. The calculator and share card are handled separately on the right.

- **Stack:** Next.js (App Router), TypeScript, React, Tailwind, Zod, deployed on Vercel.
- **Audit route:** validates input with Zod, runs rule checks, then calls the LLM with a JSON schema. The response is validated with Zod and retried once on a schema failure.
- **Prompting:** the model must quote the creator's own text for each issue and return a rewrite. Scores are numbers only.
- **Calculator:** pure functions in a shared module, unit-tested, with no network calls.
- **Share card:** `next/og` route that renders the score and revenue change from URL parameters. No store text goes into the URL.

## Timeline

The audit ships in week 1, the calculator and launch in week 2: 10 build days in all. The start date is still an open question.

| Day | Build | Requirements | Post on X |
| --- | --- | --- | --- |
| 1 | Next.js scaffold, input form and schema, 5–6 hand-written sample stores | F1 | "Scrapped the scraper": the terms-of-service pivot, with the Section 3a screenshot |
| 2 | Rule checks and scoring model | F3 | — |
| 3–4 | LLM audit with structured output, prompt tuned against the sample stores | F4, F5 | Before and after: generic advice vs. specific rewrites |
| 5 | Results page | F6 | Week 1 demo clip |
| 6–7 | Calculator, scenarios and sliders | F7, F8, F9 | The calculator formula and its assumptions |
| 8 | Audit-to-calculator link | F10 | "This fix is worth $X a month" clip |
| 9 | Share card, landing page, disclaimer, rate limiting | F11, F12 | — |
| 10 | Polish, accessibility pass, deploy to Vercel | — | Launch thread tagging Stan, with a demo video |

## Risks and open questions

**Risks**

| Risk | Mitigation |
| --- | --- |
| Audit advice reads as generic AI filler | Tune against sample stores on days 3–4. Require every issue to quote the creator's own text. |
| Stan sees the tool as competing with Stanley, their AI tool | Frame it as built for Stan creators, and ask Stan publicly for feedback in the launch thread |
| Creators type in inaccurate numbers | Label every calculator output as an estimate and show the formula |
| LLM cost spikes after launch | Rate limit, input caps, and a smaller model for v1 |
| Schedule slips | Use the cut list below |

**Cut list, in order**

1. F2: paste-everything box
2. F11: share card
3. F9: sliders (keep plain inputs)

The audit-to-calculator link (F10) is never cut. It's the feature that sets the project apart.

**Open questions**

- [ ] Start date for day 1
- [ ] Numeric targets for the success metrics
- [x] Low and high scenario factors for the calculator: ±25% on CTR and conversion (DECISIONS.md §8)
- [x] Which LLM and model size to use for v1: Claude Haiku 5.5 (DECISIONS.md §7)
- [x] Whether to ask Stan on X for a blessing before or after launch: after, publicly (DECISIONS.md §9, ToS 3e)
