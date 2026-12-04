# SlimCare — Design Brief (for design exploration)

This repository is the current working system. We are looking for a **patient-facing
design system** exploration. Everything below describes the real product; proposals
must fit this, not a different product.

## What SlimCare is

A multi-tenant patient intake & weight-management platform for Malaysian clinics
(Mounjaro/Ozempic programmes, obesity/aesthetic clinics). Two sides:

1. **Patient side (this brief's focus)** — mobile-first. Patient scans a clinic QR,
   fills an intake form, gets a login account (phone + password), then updates
   their own daily health data: mainly **weight**, optionally waist and blood
   pressure. Portal has: Today (daily update card), My progress (weight chart,
   milestones, streak, goal bar), My clinic, Profile.
   Routes: `/register/[token]`, `/portal/login`, `/portal/*`.
2. **Clinic side (do NOT redesign)** — teal, professional dashboard for staff and
   doctors; daily-reports hub replacing what clinics currently do over WhatsApp.

Stack: Next.js 16 (App Router, server components, server actions), Tailwind,
Prisma + PostgreSQL, Recharts, lucide. Styling today: `src/app/globals.css`
(`.field-input`, `.btn-*`, `brand-*` teal tokens), portal pages under
`src/app/(patient-portal)/portal/`, components under `src/components/portal/`.

## Design direction

Feminine wellness aesthetic (inspired by FemNova/HerHealth — study the language,
do not copy assets; their repo has no licence):

- Warm cream backgrounds, blush pink primary surfaces, rose for text/CTA
  (AA contrast on pastels — pastels for surfaces only, never for text),
  muted berry accents, soft sage for positive states.
- Rounded cards, soft layered shadows, gentle gradients, elegant display type.
- Decorative botanical/petal motifs ONLY on headers, empty states, celebrations.
- **Progress-reactive** states: weight trending down / streak alive → brighter,
  blooming accents; plateau/quiet days → calmer palette and supportive copy.
  Zero guilt framing.
- Beautiful weight visualisation with milestone markers and one-line insight text.
- All motion CSS-only, light, respects `prefers-reduced-motion`.

## Next feature to design for (in flight on a branch)

**General Activity Library** in the patient portal: curated low-impact activities
(walking, stretching, mobility, beginner home activities) — browse/search/filter,
step-by-step detail with original line-art illustrations, add-to-today-plan and
mark-complete, daily/weekly consistency view on the Today page. Mobile-first,
premium wellness feel — explicitly NOT a gym/bodybuilding app. Safety first:
no calorie promises, stop-exercise guidance, clinic instructions override.

## Hard constraints

- Mobile-first (patients use phones; clinic staff see desktop too).
- Existing medical-safety rules: no diagnosis-flavoured copy, no treatment advice.
- No fabricated data in UI; charts/numbers come from real records.
- Keep it fast: CSS-only animations, no heavy illustration libraries.
- Doctor/staff routes stay untouched and deliberately different in tone.

## Deliverable wanted

A design proposal (tokens, components, key screens: portal Today / My progress /
Activity library / activity detail / public registration form) that can be
implemented on top of the existing Tailwind setup — ideally as a token layer plus
component specs, so it can ship incrementally without a rewrite.
