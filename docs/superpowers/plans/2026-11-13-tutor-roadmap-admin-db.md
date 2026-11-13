# Tutor Roadmap Graph and Admin DB Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The tutor asks for study preferences, builds a roadmap graph whose nodes all get check questions, the app and `/admin` draw that graph, and `/admin` gains a controlled database manager.

**Architecture:** A new `PREFS` phase and two tools sit between `PROBE` and `PLAN` in the existing tool/phase machine. Plan nodes gain `summary`, `quizTarget`, `quizAsked`. A pure layered-DAG layout function exists twice (client, server) with one shared test vector. The DB manager is a separate Nest controller driven by Prisma DMMF plus a hand-written policy table.

**Tech Stack:** NestJS, Prisma 6 (PostgreSQL), zod, `tsx --test`; Expo 57 / React Native 0.86, `react-native-svg`; build-free vanilla JS admin console.

**Spec:** `docs/superpowers/specs/2026-11-13-tutor-roadmap-admin-db-design.md`

## Global Constraints

- Branch `dot9-tutor-roadmap`. Never push. Commit messages in English, conventional prefix, **no Co-Authored-By trailer**.
- Each task edits only the paths in its **Files** block. Other directories may be mid-edit by a parallel task: do not fix or revert anything outside your block.
- User-facing and Claude-facing strings are Vietnamese, matching the surrounding code. App strings go through `t()`.
- Baseline that must stay green: server 267 tests, client 111 tests (`pnpm --filter <pkg> test`, `pnpm --filter <pkg> typecheck`).
- `MAX_PLAN_NODES = 16`. `ask_pref` at most 4 per session. `quizTarget` 1–3, default 1. Page `size` ≤ 100, default 25.
- Masked columns return the literal `"•••"` and are never editable. No endpoint accepts SQL.
- Context discipline: grep first, read only the needed line range, never read lockfiles or `node_modules`. Final report ≤ 150 words: files changed, test counts, deviations from spec.

## Shared layout contract (Tasks 1 and 3)

`layoutPlan(nodes: { key: string; dependsOn: string[] }[]): PlanLayout`

```ts
export interface PlanLayout {
  nodes: { key: string; layer: number; x: number; y: number }[]; // x,y = top-left, input order
  edges: { from: string; to: string }[];                          // from = dependency, to = dependent
  width: number;
  height: number;
}
export const NODE_W = 168, NODE_H = 56, GAP_X = 24, GAP_Y = 56, PAD = 16;
```

- `layer` = longest dependency chain to the node; no dependencies → 0. Edges to unknown keys are dropped. If a cycle is found, every node gets layer 0.
- Order inside a layer: start from input order; sweep down (sort each layer by mean index of its parents in the layer above; a node with no parents keeps its current index), sweep up (mean index of children), sweep down again. Sorts are stable.
- `rowWidth(n) = n*NODE_W + (n-1)*GAP_X`; `width = 2*PAD + max rowWidth`; each layer is centred: `x = PAD + (maxRowWidth - rowWidth)/2 + i*(NODE_W+GAP_X)`; `y = PAD + layer*(NODE_H+GAP_Y)`; `height = 2*PAD + L*NODE_H + (L-1)*GAP_Y`.
- Empty input → `{ nodes: [], edges: [], width: 0, height: 0 }`.

Shared test vector (both copies must assert it): diamond `a`; `b←a`; `c←a`; `d←b,c` gives layers `0,1,1,2`, `width 392`, `height 312`, `a (112,16)`, `b (16,128)`, `c (208,128)`, `d (112,240)`, 4 edges.

## Review Focus

1. A session resumed (CLI respawn) while in `PREFS` must replay the preference questions and answers, not restart at probe → Task 1 test.
2. `finish` with `early: false` when every remaining node is `KNOWN` or has a check question must succeed; with one untested `SHAKY` node it must fail and name that node's title → Task 1 test.
3. DB rows whose primary key is not a UUID (`ServerSetting.id = 1`, `AuditLog.id` BigInt) must be readable by id; a malformed id is 404, not 500 → Task 2 test.
4. Deleting a `TutorSession` that still has a live process (`RUNNING` or `WAITING_LEARNER`) must be refused → Task 2 test.
5. A 16-node plan with all nodes in one layer must still render: graph scrolls horizontally and "fit" clamps at 0.5 → Task 3 layout test asserts width `2*16 + 16*168 + 15*24 = 3080`.

---

### Task 1 (A1): Tutor server — PREFS phase, plan extensions, coverage, layout

**Files:**
- Modify: `server/prisma/schema.prisma` (enum `TutorPhase`, `TutorSession`, `TutorPlanNode`)
- Create: `server/prisma/migrations/20261113090000_tutor_prefs_roadmap/migration.sql`
- Modify: `server/src/tutor/tool-schemas.ts`, `phases.ts`, `plan-graph.ts`, `tutor.service.ts` (`prepareTool` ~l.305, `replayText` ~l.244, `sessionView` ~l.552, `get` ~l.116), `prompts/20-plan.md`, `prompts/30-teach.md`
- Create: `server/src/tutor/prompts/15-prefs.md`, `server/src/tutor/plan-layout.ts`, `server/src/tutor/plan-layout.test.ts`
- Test: `server/src/tutor/tutor-domain.test.ts`, `tutor.service.test.ts`

**Interfaces — Produces:**
- Enum `TutorPhase`: `PROBE, PREFS, PLAN, TEACH, DONE`.
- `TutorSession.preferences Json?` (column `preferences`); `TutorPlanNode.summary String? @db.VarChar(300)`, `quizTarget Int @default(1) @map("quiz_target")`, `quizAsked Int @default(0) @map("quiz_asked")`.
- Tools `ask_pref` (waits) `{ topic: 'time'|'depth'|'goal'|'quiz_style'|'other', question ≤500, options: 2–5 × ≤300 }`; `prefs_done` `{ summary ≤1000, minutes?: int 5–240, depth: 'overview'|'standard'|'deep', quizStyle: 'choice'|'free'|'mixed', notes? ≤500 }`.
- `plan_init` node: adds `summary?` (≤300), `quizTarget?` (int 1–3). `finish`: adds `early?: boolean`.
- `nextPhase(current, toolName, args, knownNodeKeys)` — signature unchanged.
- `GET /v1/tutor/sessions/:id` adds `preferences` and per node `summary, quizTarget, quizAsked, dependsOn`.
- `layoutPlan` and constants exported from `server/src/tutor/plan-layout.ts` per the shared contract.

- [ ] **Step 1: Failing domain tests** in `tutor-domain.test.ts`:
  - `nextPhase('PROBE','probe_done',…)` → phase `PREFS`.
  - `nextPhase('PREFS','ask_pref',…)` stays `PREFS`; `prefs_done` → `PLAN`; `plan_init` in `PREFS` → error; `ask_pref` in `PLAN` → error.
  - `validatePlan` accepts 16 nodes, rejects 17 with `Kế hoạch tối đa 16 bước.`
  - `toolByName('ask_pref').parse` rejects 1 option and 6 options; `prefs_done` rejects `minutes: 4` and `241`; `plan_init` rejects `quizTarget: 4`.
- [ ] **Step 2: Failing layout test** `plan-layout.test.ts`: shared vector; empty input; edge to unknown key dropped; cycle `a←b, b←a` → both layer 0; 16 independent nodes → `width 3080`.
- [ ] **Step 3:** Run `pnpm --filter @studysnap/server test`; expect the new tests to fail.
- [ ] **Step 4: Schema + migration.** SQL: `ALTER TYPE "TutorPhase" ADD VALUE 'PREFS' BEFORE 'PLAN';` add the four columns; `UPDATE tutor_sessions SET preferences = '{}'::jsonb;`. Run `pnpm --filter @studysnap/server prisma:generate`. Check the package name in `server/package.json` if the filter does not match.
- [ ] **Step 5: Implement** tool schemas + descriptions, `nextPhase`, `MAX_PLAN_NODES`, `layoutPlan`.
- [ ] **Step 6: Failing service tests** in `tutor.service.test.ts` (follow the file's existing fake-process pattern):
  - full flow `probe_done → ask_pref → answer → prefs_done → plan_init` stores `preferences` and node `summary`/`quizTarget`.
  - fifth `ask_pref` is a tool error mentioning `prefs_done`.
  - `plan_init` with `preferences = null` is a tool error; with `{}` (legacy session) it passes.
  - `quiz` kind `check` increments `quizAsked`; kind `predict` does not.
  - `finish` cases from Review Focus 2; `finish { early: true }` always ends.
  - resume in `PREFS` (Review Focus 1): `replayText` output contains the preference question and the learner's answer.
- [ ] **Step 7: Implement in `tutor.service.ts`.** `ask_pref` count = number of prior `tool_call` events with `name: 'ask_pref'` for the session. `prefs_done` writes the parsed value to `preferences`. Error text for blocked `finish`: `Chưa kiểm tra các bước: <titles joined by ", ">. Hỏi quiz check cho từng bước, hoặc finish với early: true nếu người học muốn dừng.`
- [ ] **Step 8: Prompts.** `15-prefs.md` (title `# Pha 1b: điều kiện học`): ask 2–4 `ask_pref` questions from the frame time / depth / goal / quiz style, skip what the learner already stated, then `prefs_done`. Amend `20-plan.md` and `30-teach.md` per spec §1–2. Confirm `prompts.ts` picks up the new file by its sort order.
- [ ] **Step 9:** `pnpm --filter @studysnap/server test && pnpm --filter @studysnap/server typecheck` → all pass.
- [ ] **Step 10: Commit** only this task's paths: `feat(tutor): preference phase, roadmap node coverage and plan layout`.

---

### Task 2 (A2): Admin DB API

**Files:**
- Create: `server/src/admin/db/db-policy.ts`, `db-catalog.ts`, `admin-db.service.ts`, `admin-db.controller.ts`, `admin-db.dto.ts`, `admin-db.test.ts`
- Modify: `server/src/admin/admin.module.ts` (register controller + service)

**Interfaces — Produces** (all under the API prefix, guards `AccessTokenGuard, AdminGuard`, same decorators as `admin-console.controller.ts`):
- `GET admin/db/models` → `{ name, count, readOnly, deletable, columns: { name, type, isId, nullable, editable, masked, enumValues? }[] }[]`
- `GET admin/db/:model?page&size&sort&dir&q` → `{ rows, total, page, size }`
- `GET admin/db/:model/:id` → `{ row, cascade: { relation: string; model: string; count: number }[] }`
- `PATCH admin/db/:model/:id` body `{ changes: Record<string, unknown> }` → `{ row }`
- `DELETE admin/db/:model/:id` → `{ deleted: true }`
- `db-policy.ts`: `export const DB_POLICY: Record<string, { editable: string[]; deletable: boolean; masked: string[] }>`; models absent from it are read-only, not deletable.

- [ ] **Step 1: Failing tests** `admin-db.test.ts` (use the fake-Prisma style of `admin-console.test.ts`):
  - models list includes every DMMF model; `User.passwordHash` is `masked: true, editable: false`.
  - list rows: masked column equals `"•••"`; BigInt and Decimal are strings; relation fields absent.
  - unknown model → `NotFoundException`; `size=500` clamps to 100; `sort` on a masked or unknown column → `BadRequestException`.
  - `PATCH User { displayName }` updates and writes `AuditLog` `DB_ROW_UPDATED` with before/after; `PATCH User { passwordHash }` and `{ email }` → 400; wrong type (`tutorOptIn: "yes"`) → 400.
  - `DELETE` on `User`, `AuditLog`, `TutorEvent` → `ForbiddenException`; on `Card` deletes and audits `DB_ROW_DELETED`.
  - Review Focus 3: `ServerSetting` id `"1"` and `AuditLog` id `"12"` resolve; id `"abc"` on a UUID model → 404.
  - Review Focus 4: `TutorSession` delete refused unless `endedAt` is set.
  - `Session` delete refused when the row's `userId` is the acting admin.
  - `cascade` counts direct child rows per relation.
- [ ] **Step 2:** Run tests, expect failures.
- [ ] **Step 3: `db-catalog.ts`** from `Prisma.dmmf.datamodel`: scalar + enum fields only; `Bytes` always masked; delegate lookup by lower-camel model name.
- [ ] **Step 4: `db-policy.ts`** per the spec §4 table. For `Course, Week, Deck, Slide, Capture, Card` read the schema and list editable columns explicitly: text, boolean flags, enums, archive/soft-delete dates; never ids, foreign keys, file paths/keys, hashes, counters or timestamps managed by Prisma. Put the final lists in your report.
- [ ] **Step 5: Service + controller.** `q`: case-insensitive `contains` over unmasked string columns, plus equality on id/foreign-key columns when `q` parses as their type. Value coercion by DMMF type; `null` only when nullable. Writes throttled `@Throttle({ default: { limit: 30, ttl: 60_000 } })`. Audit metadata `{ changes: { col: { from, to } } }`, masked values omitted.
- [ ] **Step 6:** `pnpm --filter @studysnap/server test && pnpm --filter @studysnap/server typecheck` → pass (ignore failures located only under `server/src/tutor/`, which Task 1 is editing; name them in the report).
- [ ] **Step 7: Commit** only this task's paths: `feat(admin): database manager API with column policy and audit`.

---

### Task 3 (A3): App roadmap graph

**Files:**
- Create: `client/src/domain/plan-layout.ts`, `plan-layout.test.ts`, `client/src/features/tutor/PlanGraph.tsx`
- Modify: `client/src/domain/tutor.ts`, `tutor.test.ts`, `client/app/tutor/[sessionId].tsx`, `client/package.json` (+ lockfile via installer)

**Interfaces:**
- Consumes (event shapes fixed by Task 1; do not wait for it): `tool_call` payload `{ toolCallId, name, args, waits }` with `name` ∈ existing + `ask_pref` `{ topic, question, options }`, `prefs_done` `{ summary, minutes?, depth, quizStyle, notes? }`; `plan_init` nodes carry `dependsOn`, optional `summary`, `quizTarget`; `quiz` args carry `kind: 'predict'|'check'`. New phase value `PREFS`.
- Produces: `TutorNode` = `{ key, title, status, note, dependsOn: string[], summary: string | null, quizTarget: number, quizAsked: number }`; `TutorState` adds `activeNodeKey: string | null`, `preferences: { summary: string; minutes: number | null; depth: string; quizStyle: string; notes: string | null } | null`; `QuestionKind` adds `'pref'`; `<PlanGraph nodes={TutorNode[]} activeKey={string | null} />`.

- [ ] **Step 1: Failing tests.** `plan-layout.test.ts`: same five cases as Task 1 Step 2. `tutor.test.ts`: `plan_init` keeps `dependsOn`/`summary`/`quizTarget` (default 1); two `check` quizzes on a node → `quizAsked 2`, a `predict` adds 0; `ask_pref` yields a pending question of kind `pref` with options; `prefs_done` fills `preferences`; `activeNodeKey` follows the latest `explain`/`quiz`; a second `plan_init` resets counts.
- [ ] **Step 2:** `pnpm --filter @studysnap/client test` → new tests fail.
- [ ] **Step 3:** Implement `layoutPlan` (shared contract) and the reducer changes. `TutorPhase` type gains `'PREFS'`.
- [ ] **Step 4:** `cd client && npx expo install react-native-svg`.
- [ ] **Step 5: `PlanGraph.tsx`.** `Svg` sized `width*scale × height*scale` inside a horizontal `ScrollView` inside a vertical one, max height 360. Node = `Rect` rx 10 + up to two lines of `SvgText` (split title on spaces, ~20 chars per line, ellipsis). Edge = cubic `Path` from parent bottom-centre to child top-centre with control points at the vertical midpoint, arrowhead `Marker`. Colours from the existing theme `colors`: `UNKNOWN` border/neutral, `SHAKY` warning, `KNOWN`/`TAUGHT`/`CHECKED` success at rising opacity; active node gets a 2.5px accent stroke. Buttons bottom-right: − / fit / +, scale steps 0.5, 0.75, 1, 1.25, 1.5; fit = `clamp(containerWidth / layout.width, 0.5, 1)`. Tapping a node shows a card below: title, summary, status label (reuse `NODE_LABEL`), `t('Đã hỏi {a}/{b} câu')` in the project's interpolation style, note.
- [ ] **Step 6: Screen.** Replace the flat plan block (~l.107) with a collapsible section titled `t('Lộ trình')` holding `PlanGraph`, expanded when the plan first appears. Question card label for kind `pref`: `t('Điều kiện học')`; hide the confidence control for it. Add the new strings wherever the i18n catalogue requires.
- [ ] **Step 7:** `pnpm --filter @studysnap/client test && pnpm --filter @studysnap/client typecheck` → pass.
- [ ] **Step 8: Commit** only this task's paths plus `pnpm-lock.yaml`: `feat(client): roadmap graph and preference questions in the tutor screen`.

---

### Task 4 (A4): Admin web — Data tab and session graph (after Tasks 1–2 are merged)

**Files:**
- Create: `server/src/admin/web/assets/db.js`, `graph.js`
- Modify: `server/src/admin/web/assets/index.html`, `app.js`, `app.css`, `server/src/admin/web/admin-web.controller.ts` (`ADMIN_WEB_PATHS` + routes for the two new files), `server/src/admin/admin-console.controller.ts`, `admin-console.service.ts`, `admin-console.test.ts`

**Interfaces:**
- Consumes: Task 2 endpoints; Task 1 `layoutPlan`, node columns, `preferences`.
- Produces: `GET admin/tutor/sessions/:id` → `{ session: <same fields as the list row>, preferences, nodes: { key, title, status, note, summary, quizTarget, quizAsked, dependsOn }[], layout: PlanLayout }`; unknown id → 404.

- [ ] **Step 1: Failing test** in `admin-console.test.ts`: session detail returns nodes and a `layout` whose node count matches; unknown id → `NotFoundException`.
- [ ] **Step 2:** Implement service method `tutorSession(id)` + controller route; run server tests.
- [ ] **Step 3: Serving.** Add `admin/db.js` and `admin/graph.js` to `ADMIN_WEB_PATHS` and the controller the same way `app.js` is served; add both `<script defer>` tags and the tab button `<button data-tab="db">Dữ liệu</button>`. CSP stays unchanged: no inline script or style attributes built from strings — use `el()` and classes, and set SVG geometry through attributes.
- [ ] **Step 4: `db.js`** per spec §4 Web, reusing `api`, `el`, `flash`, `badge` from `app.js` and registering itself in `tabs`. Delete dialog requires typing the model name and lists `cascade` counts. Save sends only changed columns.
- [ ] **Step 5: `graph.js` + session detail.** Clicking a row in "Phiên gia sư" renders the detail: preference table, read-only SVG from `layout` (same status colour classes as the app's meaning, defined in `app.css` for light and dark), drag to pan and wheel to zoom via `viewBox`, per-node `quizAsked/quizTarget`.
- [ ] **Step 6: Verify.** Server tests + typecheck pass. Start the API if a local database is reachable and exercise both tabs with `curl` against the JSON endpoints; otherwise state that browser verification is left to the main session.
- [ ] **Step 7: Commit:** `feat(admin): data tab and tutor session roadmap view`.

---

### Task 5 (A5): Docs, OpenAPI, i18n sweep (after Task 4)

**Files:** `contracts/openapi.yaml`, `README.md`, `docs/mvp-readiness.md`, `docs/deployment*.md` if it lists admin features, client i18n catalogue files.

- [ ] **Step 1:** OpenAPI: `TutorPhase` adds `PREFS`; tutor session schema adds `preferences` and node fields; document the five `admin/db` routes and `admin/tutor/sessions/{id}` in the same style as the existing admin routes.
- [ ] **Step 2:** Docs: a "Đợt 9" section in `docs/mvp-readiness.md` (what landed, what is unverified: Docker build, real migration, simulator, browser); README feature list; note that `react-native-svg` requires an app rebuild.
- [ ] **Step 3:** Grep the client for every `t('…')` string added in Task 3 and make sure each has an entry wherever the catalogue needs one.
- [ ] **Step 4:** `pnpm test && pnpm typecheck` from the repo root → pass. `npx @redocly/cli lint contracts/openapi.yaml` if available offline; otherwise say it was skipped.
- [ ] **Step 5: Commit:** `docs: record Đợt 9 roadmap graph and admin DB manager`.

---

## Integration (main session)

After wave 1: full `pnpm test` + `pnpm typecheck`, read each agent's report, spot-check `db-policy.ts` and the migration SQL. After wave 3: one code review pass over `git diff v2-ai-test...HEAD`, then simulator and browser checks.
