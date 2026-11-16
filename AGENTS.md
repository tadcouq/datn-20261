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
- Check which branch holds the newest code with `git branch -a --sort=-committerdate` and `git log`.
  As of 16/11/2026 the newest code is the stack `v2-ai-test` → `dot9-tutor-roadmap` →
  `dot10-tutor-runtimes`. The `v2` branch stops before Đợt 7 and carries only a short summary for the
  owner (`docs/progress.md`, `docs/features.md`).
- When a document and the code disagree, the code and `git log` are right. Fix the document as part of
  your work.
- Work on a new branch in your own git worktree, stacked on the newest branch. The owner and other
  agents may be using the main checkout at the same time.

## 2. Plan

1. **Say what done means.** Restate the request in one or two sentences, then name the evidence that
   will prove it is finished: which test passes, which endpoint returns what, which screen shows what.
   If you cannot name the evidence, you do not understand the task yet.
2. **Read the code before you design.** Find how the repository already solves a similar problem and
   follow that pattern. Trace the callers of anything you intend to change. Never describe or modify
   code you have not opened.
3. **Know the fixed decisions.** They are in `docs/status.md` section 2 and `docs/architecture.md`
   section 1.2. A plan that breaks one of them is wrong however good the code is. The ones most often
   hit:
   - Capture OCR is Apple Vision on the device only. The server receives OCR text, never the image.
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
- Commit in small steps with conventional subjects, as in the existing history:
  `feat(tutor): …`, `fix(client): …`, `docs: …`. Do not add a `Co-Authored-By` trailer.
- Never commit `.env` files, keys or tokens. Never push to `main`, force-push or merge without the
  owner asking. The owner pushes the stacked branches.
- End with a report the owner can act on: what changed and on which branch, what you verified and
  how, what remains unverified, which assumptions you made, and the next command to run.
