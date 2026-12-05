# Working rules for agents on StudySnap

These are the rules to follow when you plan, check and fix work in this repository. They are written for
any model or agent that picks the project up later, with no memory of earlier sessions. The same text is
kept in two places, `AGENTS.md` at the repository root and `docs/agent-rules.md`; when you change one,
change the other in the same commit.

The project's documents and UI strings are in Vietnamese. Keep them in Vietnamese. Code, identifiers and
commit messages are in English.

## 1. Orient before anything else

You start with no context, and the documents can lag behind the code. Establish the real state first.

- Read `docs/status.md` first. It holds the current state, what has been verified, the assumptions that
  wait for the owner, the history by batch ("Đợt") and the known bugs. Then read
  `docs/architecture.md`, `docs/development.md` or `docs/deployment.md` as the task needs.
- Since 17/11/2026 the main working branch is `demo`. It holds the newest code (it was stacked on
  `dot10-tutor-runtimes`, which sits on `dot9-tutor-roadmap` and `v2-ai-test`). Confirm with `git log`.
  The `v2` branch stops before Đợt 7 and carries only a short summary for the owner
  (`docs/progress.md`, `docs/features.md`, on `v2` only). On `demo` the product overview for readers
  outside the team is `docs/product-brief.md`.
- When a document and the code disagree, the code and `git log` are right. Fix the document as part of
  your work.
- Commit on `demo`. Do not open new branches by default. Make a short-lived branch off `demo` only when
  another agent is working at the same time and you need your own worktree; hand it back to the owner to
  merge into `demo`, and do not keep it alive afterwards.
- A knowledge graph of the repository (graphify) is kept in the main checkout. You may use it to find
  your way around faster. Section 6 says how to use it and when to rebuild it.
- Section 7 is the standard for the code you write. Section 8 covers working next to other agents and
  keeping your context small.

## 2. Plan

1. **Say what done means.** Restate the request in one or two sentences, then name the evidence that
   will prove it is finished: which test passes, which endpoint returns what, which screen shows what.
   If you cannot name the evidence, you do not understand the task yet.
2. **Read the code before you design.** Find how the repository already solves a similar problem and
   follow that pattern. Trace the callers of anything you intend to change. Never describe or modify
   code you have not opened. The graph (section 6) can point you to the files; it does not replace
   opening them.
3. **Know the fixed decisions.** They are in `docs/status.md` section 2 and `docs/architecture.md`
   section 1.2. A plan that breaks one of them is wrong however good the code is. The ones most often
   hit:
   - Capture OCR is Apple Vision on the device by default. Since 17/11/2026 the learner may opt in to
     server OCR (`POST /captures/ocr`, Claude CLI with haiku): the image is held in memory for one turn
     and never stored. Every other path still sends OCR text only, never the image.
   - A capture is never attached to a slide automatically. The user picks a slide or `NONE`.
   - Tutor runtimes are self-hosted CLIs (`CLAUDE_CLI`, `CODEX_CLI`) using the host's own login.
     Opening them to other members on a personal subscription may break the provider's terms.
   - Never copy code or prompts from `learnharness` (AGPL-3.0).
   - The UI says "Claude Agent (server)", not "Claude Code".
   - API responses are wrapped as `{ data, traceId }`, and `contracts/openapi.yaml` is the contract.
4. **Slice the work in the repository's order.** Contract (`contracts/openapi.yaml`) → Prisma schema
   and migration → server module with its tests → client with its tests → documents. Each slice ends
   with `pnpm typecheck` and `pnpm test` passing, and gets its own commit.
5. **Keep to the scope that was asked.** When you find a nearby problem, write it down in
   `docs/status.md` (known bugs or open items) and leave the code alone. A fix nobody asked for is a
   change nobody reviewed.
6. **Decide what you can, ask what you cannot.** For a detail that is easy to reverse, choose the
   sensible option, continue, and record it under "Giả định chờ chủ dự án duyệt" in `docs/status.md`
   so the owner can overrule it. Stop and ask the owner when the choice changes product scope, deletes
   or migrates real data, spends money, touches provider terms or licences, or publishes anything
   outside the machine.
7. **Plan the risky steps.** Before a migration or a Docker rebuild, back up the local database
   (`pg_dump`, command in `docs/deployment.md`). Never run `docker compose down -v` as routine: `-v`
   deletes all local data. Migrations only go forward; do not edit one that has already been applied.

## 3. Check

A claim is only as good as the evidence behind it. "It should work" is not a result.

1. **Run it and read the output.** Do not report a pass that you did not see in this session. Results
   from an earlier session, or from the documents, are leads to confirm.
2. **Climb as far up this ladder as the change requires:**

   | Change | Minimum check |
   |---|---|
   | Any code | `pnpm typecheck` and `pnpm test` at the repository root |
   | Server behaviour or API | The above, plus a real HTTP call against the running server |
   | Prisma schema | Backup, then the migration applied to local Postgres, then the API exercised |
   | Server code used by the Docker stack | Rebuild the `api` and `deck-worker` images; migrations run when `api` starts |
   | Client screen or flow | Release build on the iOS Simulator and a screenshot of the screen |
   | Native dependency or config plugin | `npx expo prebuild --platform ios`, rebuild the app, repackage the unsigned IPA |
   | `contracts/openapi.yaml` | The file parses, and paths, fields and error codes match the implementation |

   Build and simulator commands are in `docs/development.md` section 6. Verify on the Simulator on the
   Mac, not by installing on the owner's iPhone. `client/ios` is generated and is not in git.
3. **Write the test before the code.** For a new behaviour or a bug, write the test, watch it fail for
   the right reason, then make it pass. A test that has never failed has not shown that it tests
   anything.
4. **Never make a check pass by weakening it.** Do not delete or skip a test, loosen an assertion, add
   `any` or `@ts-ignore`, or catch and discard an error to get a green run. If a test is wrong, say
   why and fix the test openly in its own commit.
5. **Review your own diff.** Read `git diff` from top to bottom before you commit. Every hunk must
   belong to the task. Remove debug output, stray files and unrelated formatting changes.
6. **Read the request again at the end.** Compare what was asked, point by point, with what you
   delivered. Catching a missing point here is cheap.
7. **Report in three separate states,** the way `docs/status.md` does: has code and tests; verified by
   running it for real (say where: Docker, HTTP, simulator, real provider); not verified. Having code
   is not the same as being accepted. If something cannot be checked in your environment (a real
   iPhone, a real provider key, an Apple entitlement), say so and list it under "Chưa kiểm chứng".
8. **A failure you did not cause is still reported.** Give the failing output and say that it predates
   your change, with the evidence (for example, the same failure on the parent commit).

## 4. Fix

1. **Reproduce first.** Get the failure to happen on demand and keep the exact error text. If you
   cannot reproduce it, you cannot know that you fixed it.
2. **Find the cause before you change code.** Read the whole error and the stack trace, then follow
   the data back to where it first goes wrong. Check what changed recently with `git log` and
   `git diff`.
3. **Test one hypothesis at a time.** State it ("X fails because Y"), make the smallest change that
   tests it, and look at the result. Several changes at once leave you not knowing which one mattered.
4. **Fix the cause where it is,** with the smallest change that removes it. A guard that hides the
   symptom further down leaves the bug alive for the next caller.
5. **Look for the same mistake elsewhere.** The same pattern often sits in sibling modules, in the
   other runtime adapter, or mirrored between client and server (for example `layoutPlan`).
6. **Lock it in with a regression test,** one that fails without the fix. Then run the whole suite,
   because a fix in one module can break another.
7. **Stop after two failed attempts.** If the second fix does not work either, your picture of the
   problem is wrong. Go back to step 2 and question the assumptions. Do not stack a third patch on top.
8. **Correct the record.** If something you or the documents reported earlier turns out to be wrong,
   say so plainly and fix the document. Do not quietly rewrite history.

## 5. Record and hand over

The next agent knows only what is written down.

- Update `docs/status.md` when a batch lands: current state, the new test counts, what was verified
  and where, what was not, new assumptions, and a short entry in the history by batch. Update
  `docs/architecture.md`, `docs/development.md` or `docs/deployment.md` when behaviour, commands or
  configuration changed. Tell the owner what to refresh in their summary on `v2`.
- After a large change, record whether the graphify graph needs a rebuild (section 6.3).
- Commit in small steps with conventional subjects, as in the existing history:
  `feat(tutor): …`, `fix(client): …`, `docs: …`. Do not add a `Co-Authored-By` trailer.
- Never commit `.env` files, keys or tokens. Never push to `main`, force-push or merge without the
  owner asking. The owner pushes `demo`.
- End with a report the owner can act on: what changed and on which branch, what you verified and
  how, what remains unverified, which assumptions you made, and the next command to run.

## 6. The knowledge graph (graphify)

graphify is installed on the owner's machine (`graphify` on the PATH, and the `/graphify` skill in
Claude Code). It turns the repository into a graph of files, symbols and documents that you can query.
Using it is optional. If the command or the graph is missing, work with search and file reads as usual.

### 6.1 Where the graph is and how far to trust it

- A graph is a folder with `graph.json`, `GRAPH_REPORT.md` (overview, hubs, communities) and
  `graph.html`. The graphs live in the main checkout and are not in git (`graphify-out/` and `.claude/`
  are both ignored), so a fresh worktree does not have them.
- The "Graphify" line in `docs/status.md` section 1 gives the folder of the current graph, the branch
  and date it was built from, and whether it is current. Read it before you rely on a graph. As of
  05/12/2026 the current graph is `graphify-out/` at the root of the main checkout, rebuilt from `demo`
  (`cc6f151`). `.claude/graphify-out-dot12/` and `.claude/graphify-out-dot10/` describe older trees; do
  not use them for current work.
- A graph is a snapshot of the tree it was built from. The first line of `GRAPH_REPORT.md` gives the
  build date.
- A graph answer is a lead. It tells you where to look; the code and `git log` remain the truth
  (section 1). Open every file the graph names before you describe or change it, and do not cite the
  graph as evidence in a check (section 3).

### 6.2 Using it

Run these from your worktree and point `--graph` at the current graph in the main checkout.
`git worktree list` prints the main checkout on its first line.

```bash
G="<main checkout>/graphify-out/graph.json"
graphify query "how does the tutor pick a runtime" --graph "$G"   # broad context for a question
graphify explain "TutorRuntimeRegistry" --graph "$G"              # one node and its neighbours
graphify path "TutorRuntimeRegistry" "CodexTutorRuntime" --graph "$G"  # how two things connect
graphify affected "TutorRuntime" --graph "$G"                     # what a change may reach
```

Node names must match the graph; when a name is not found, run `query` first and copy the label from
its output. If the current graph is stale and you need a fresh one for your own work, run
`graphify update .` in your worktree. It parses the code only, needs no LLM, takes under a minute,
and writes an ignored `graphify-out/` that belongs to that worktree and disappears with it.

### 6.3 After a large change: note whether a rebuild is needed

When your work is done, decide whether the current graph still describes the code, and write the
answer down. A rebuild is needed when the change did any of these:

- added, removed, renamed or moved a module, a screen or a set of files;
- changed `contracts/openapi.yaml` or the Prisma schema;
- changed which modules call or import which (a new adapter, a new registry, a split service);
- restructured the documents, or landed a batch ("Đợt").

A fix inside existing functions, a UI string or a test added next to its file does not need one.

There are two kinds of rebuild. Say which one applies:

| What changed | Rebuild | Cost |
|---|---|---|
| Code only | `graphify update .` in a checkout of the newest branch | No LLM, under a minute |
| Documents, or a first full build | `/graphify . --update` (or `/graphify .`) in the assistant | LLM tokens |

Both write `graphify-out/` in the folder they run in. Record the result in the "Graphify" line of
`docs/status.md` section 1: the folder of the current graph, the date, the branch it was built from,
and either "current" or "rebuild needed" with the kind and the reason. Repeat it in your final report
with the command to run.

A graph must be built from a checkout that holds the code it describes. Do not rebuild in the main
checkout from a worktree session: it may hold another branch, and the owner or another agent may be
using it. Leave the note and the command for the owner. Run the code-only rebuild yourself only when
you are working in the main checkout or the owner asks. The document rebuild spends LLM tokens, so it
is always the owner's call (section 2, rule 6).

## 7. Write the smallest complete change

This is the standard for every change, and above all for code. Sections 2 to 4 still apply; where they
ask for more (a test written first, a check on the simulator), they win.

### 7.1 Before you write

Read the task and the code it touches. List every place your change must reach: callers, tests,
fixtures, config, exports. Check what your change could break for users: data it would destroy or
expose, callers that stop working. That is scope. Extra features are not.

### 7.2 The smallest complete change

Take the first option that fully works:

1. Does it need to exist? Skip features, options and flexibility nobody asked for, and name them in one
   line. A vague request ("build me X") gets the smallest version that does the core job.
2. Already in this codebase (a helper, component, service, pattern)? Use it the way the surrounding
   code does.
3. Standard library or a platform feature? Use it, unless the project has its own. A house component
   (`client/src/components/ui/`) beats a native widget.
4. An installed dependency? Use it. Never add a dependency for a few lines.
5. Can it be one line a reader gets at a glance? One line.
6. Otherwise: the minimum code that works.

Be lazy about the solution, never about the change itself: finish every part the task needs, including
the callers, tests and fixtures your change breaks.

- No abstraction, wrapper, type conversion, option, config, boilerplate or "for later" code nobody
  asked for. Keep values in the form the platform already gives you. Deletion beats addition. Keep the
  structure the codebase already has: its layers, interfaces and conventions.
- The shortest working diff wins, once you know everything it must touch. A one-liner that needs
  decoding is not short.
- Comment only the why the code cannot show, in one line.
- Bug fix: before you edit, grep every caller of the function you touch, then fix the root cause once
  in the shared code.
- Code you move or merge keeps its error handling and validation.
- Between options of equal size, take the one that is correct on edge cases.
- Lazy code without its check is unfinished: new non-trivial logic (a branch, a loop, a parser, money
  or security, or a whole new script or app) leaves one small test or an assert-based self-check.
  Trivial changes need none.
- A shortcut with a known limit gets a code comment in this form:
  `shortcut: <the limit>, <when to upgrade>`.
- Never cut: validation at trust boundaries, error handling that prevents data loss, security,
  accessibility, the calibration real hardware needs, anything the user asked for.

The text of this section comes from the ponytail plugin (MIT, © 2026 DietrichGebert), which the owner
has installed; in Claude Code the `ponytail` skill applies the same rules.

## 8. Other agents, and a small context

Several agents often work on this repository at the same time, each in its own session. Every token an
agent reads is paid for again on each later turn, so a small context is cheaper and also keeps the
agent accurate.

### 8.1 Working next to other agents

- When agents run in parallel: one agent, one worktree, one short-lived branch off `demo` (section 1).
  Do not edit, reset or delete another agent's worktree or branch, and leave the main checkout to the
  owner.
- Split parallel work so that the file sets do not overlap. The files everyone touches
  (`contracts/openapi.yaml`, the Prisma schema and migrations, `docs/status.md`, the i18n strings)
  belong to one agent at a time; change them last and keep the hunk small so the branches merge
  cleanly.
- The machine has one Docker stack (`studysnap-local`), one local Postgres and one Simulator. A
  rebuild, a migration or a simulator run by two agents at once corrupts both results. If another
  agent may be using them, do the checks you can do alone (`pnpm typecheck`, `pnpm test`) and list the
  rest under "Chưa kiểm chứng" for one agent to run at the end.
- Subagents run on Sonnet unless the owner names another model for the task (in Claude Code: pass
  `model: "sonnet"` on every Agent call).
- Spawn a subagent only for work that is noisy and separable: a wide search, a log trawl, an
  independent slice. A subagent starts cold and reads the context again, so for a small task it costs
  more than doing the work yourself.
- Brief a subagent so that it does not have to rediscover anything: the goal, the exact paths, the
  fixed decisions that apply, what done means, and the form of the answer (conclusions with
  `path:line`, no file dumps, a length limit).
- Coordination between agents goes through git and `docs/status.md`. What is only in a chat is lost
  when the session ends.

### 8.2 Keeping the context small

- Read `docs/status.md`, then only the document and the files the task needs. Do not read the whole
  `docs/` folder or a whole module to "get oriented".
- Find before you read: use the graph (section 6) or a search to get `path:line`, then read that part
  of the file. Do not read a file again that you have already read in this session.
- Keep command output short. Send long output to a file and read the end of it or search it: test
  runs, `xcodebuild`, `docker compose build`, `pnpm install`. The line you need is the failure or the
  summary.
- Do not paste a large diff, log or file into your messages or into a subagent's brief. Give the path.
- Push a noisy investigation into a subagent and keep only its conclusion (section 8.1).
- One task per session. When a slice is committed and recorded in `docs/status.md`, the next slice can
  start from a compacted or fresh context; the documents carry the state, the chat does not need to.
- Load a skill, a plugin tool or an MCP server only when the task needs it.
- Write reports and commit messages once, short, in the form section 5 asks for. Do not repeat the
  same summary after every step.
