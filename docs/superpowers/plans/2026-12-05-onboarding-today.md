# Thiết lập lần đầu + tab Hôm nay — kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người mới được dẫn từ chọn server tới môn đầu tiên; mỗi lần mở app vào tab "Hôm nay" thấy một
việc nên làm tiếp, danh sách Bắt đầu tự tích và lịch tháng đánh dấu ngày có học.

**Architecture:** Toàn bộ trên client (không sửa server/contract/Prisma). Logic thuần trong
`client/src/domain/today.ts` và `client/src/settings/onboarding.ts` (test bằng `node:test`); SQL mỏng trong
`client/src/db/today.repository.ts`; màn mới dùng token giao diện mới.

**Tech Stack:** Expo Router, React Native, expo-sqlite, `node:test` qua `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-05-onboarding-today-design.md`

## Global Constraints

- Mọi chuỗi UI tiếng Việt qua `t()` và có khoá trong `client/src/i18n/en.json` (test `client/src/i18n/core.test.ts:41` bắt thiếu).
- Tab ≤ 5: Hôm nay · Môn học · Chụp · Card · Ôn tập. Mở app (đã đăng nhập, đã xong thiết lập) vào Hôm nay.
- Chạm ≥ 44 pt, chữ nền 16, không dùng màu là tín hiệu duy nhất, không emoji làm icon (dùng `Icon` trong `client/src/components/ui`).
- Đăng nhập bắt buộc; chỉ bước AI và bước môn đầu có "Bỏ qua"; bỏ qua vẫn đặt cờ.
- Cờ thiết bị: khoá `onboarding.completed` trong bảng `settings` (không bị xoá khi đổi tài khoản).
- Ngày học = ngày có ≥1 lượt ôn Card (`card_review_log`) hoặc ôn v1 (`review_logs`) hoặc ≥1 ảnh (`photos`, `capture_jobs`), theo giờ máy (`toLocalDate`).
- Hôm nay hiện ngay từ SQLite; phần cần API tải sau, lỗi mạng không chặn màn.
- Mỗi task kết thúc bằng `pnpm typecheck` và `pnpm test` ở gốc repo pass, rồi commit (không `Co-Authored-By`).

## Review Focus

1. Server không tới được khi mở Hôm nay → màn vẫn hiện từ SQLite, phần API im lặng bỏ qua (Task 4 test `loadToday` với fetcher lỗi).
2. Lượt ôn lúc 23:30 giờ máy ngày cuối tháng (lưu `reviewed_at` UTC) → rơi đúng ô ngày đó, không sang tháng sau (Task 1 test).
3. 0 thẻ đến hạn nhưng có thẻ nháp → việc tiếp theo là duyệt nháp, không bao giờ "Ôn 0 thẻ" (Task 1 test).
4. Người dùng cũ cập nhật app (có phiên, chưa có cờ) → không bị đưa vào thiết lập, cờ được đặt (Task 2 test).
5. Bản build không có `EXPO_PUBLIC_API_BASE_URL` mà chọn "Được bạn bè mời" → vẫn phải nhập địa chỉ, không rơi vào màn đăng nhập trỏ `localhost` (Task 2 test).

---

### Task 1: Logic Hôm nay (domain thuần)

**Files:**
- Create: `client/src/domain/today.ts`
- Test: `client/src/domain/today.test.ts`

**Interfaces:**
- Consumes: `toLocalDate(date: Date): string` từ `client/src/domain/progress.ts`.
- Produces:
```ts
export interface TodayCounts {
  dueCards: number;            // card_cache next_review_at <= now
  draftCards: number | null;   // null = chưa tải được từ API
  pendingCaptures: number;     // capture_jobs match_status IN ('PENDING','SUGGESTED')
  fullCourseWithoutDeck: { id: string; title: string } | null;
  activeTutor: { sessionId: string; courseTitle: string } | null;
  courseCount: number; deckCount: number; captureCount: number; reviewCount: number;
}
export type NextAction =
  | { kind: 'review'; count: number; minutes: number }
  | { kind: 'drafts'; count: number }
  | { kind: 'confirm'; count: number }
  | { kind: 'upload'; courseId: string; courseTitle: string }
  | { kind: 'tutor'; sessionId: string; courseTitle: string }
  | { kind: 'createCourse' }
  | { kind: 'capture' };
export function nextAction(c: TodayCounts): NextAction;
export type ChecklistStep = 'course' | 'deck' | 'capture' | 'drafts' | 'review';
export function startChecklist(c: TodayCounts): Array<{ step: ChecklistStep; done: boolean }>;
export interface StudyDayCount { localDate: string; reviews: number; captures: number }
export interface MonthCell { localDate: string | null; day: number | null; reviews: number; captures: number; studied: boolean; isToday: boolean; future: boolean }
export function buildMonthGrid(year: number, month0: number, days: StudyDayCount[], today: string): MonthCell[][]; // tuần bắt đầu T2, ô ngoài tháng localDate=null
export function studyDaysFromTimestamps(reviewIsoTimes: string[], captureLocalDates: string[]): StudyDayCount[];
```

- [ ] **Step 1: Write the failing tests** — `today.test.ts` với `describe('today')`:
  - `nextAction` ưu tiên: due 12 + drafts 3 → `{kind:'review', count:12, minutes:6}` (phút = `Math.max(1, Math.ceil(count*30/60))`); due 0, drafts 3 → `drafts`; due 0, drafts `null`, pending 2 → `confirm`; chỉ `fullCourseWithoutDeck` → `upload`; chỉ `activeTutor` → `tutor`; `courseCount 0` → `createCourse` (đứng trước mọi thứ trừ review/drafts/confirm); không gì → `capture`.
  - `startChecklist`: `courseCount 1, deckCount 0, captureCount 2, draftCards 0, reviewCount 0` → done = `[true,false,true,true,false]` (bước `drafts` done khi `draftCards === 0 && reviewCount + dueCards > 0` hoặc `reviewCount > 0`; `draftCards === null` → không done).
  - `buildMonthGrid(2026, 11, [...], '2026-12-05')`: 5 hàng × 7 cột; ô đầu (T2 30/11) `localDate null`; ô `2026-12-05` `isToday`; `2026-12-06` `future`; ô có `reviews 2` → `studied true`.
  - `studyDaysFromTimestamps([new Date(2026, 10, 30, 23, 30).toISOString()], [])` → một phần tử `localDate '2026-11-30'` (23:30 giờ máy, dù UTC có thể đã sang ngày khác); hai mốc cùng ngày giờ máy gộp thành `reviews: 2`; `captureLocalDates ['2026-11-30']` cộng vào `captures: 1` của cùng ngày.

- [ ] **Step 2: Run** `cd client && pnpm exec tsx --test src/domain/today.test.ts` — Expected: FAIL, không tìm thấy `./today`.
- [ ] **Step 3: Implement** các hàm trong `client/src/domain/today.ts` (không import RN).
- [ ] **Step 4: Run** lại lệnh trên — Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): today next-action, start checklist and month grid`

### Task 2: Cổng thiết lập (onboarding gate)

**Files:**
- Create: `client/src/settings/onboarding.ts`, `client/src/settings/onboarding.test.ts`
- Modify: `client/src/settings/developer.ts:6` (thêm `export const HAS_BUILD_API_URL = Boolean(process.env.EXPO_PUBLIC_API_BASE_URL);`)

**Interfaces:**
- Consumes: `getSetting/setSetting/deleteSetting` (`client/src/db/settings.repository.ts:3,12,17`).
- Produces:
```ts
export const ONBOARDING_KEY = 'onboarding.completed';
export type GateTarget = 'welcome' | 'login' | 'app';
export function onboardingGate(s: { done: boolean; hasSession: boolean; hasCachedCourses: boolean }): { target: GateTarget; markDone: boolean };
export function invitedNeedsServerStep(hasBuildApiUrl: boolean): boolean;
export async function isOnboardingDone(): Promise<boolean>;
export async function markOnboardingDone(): Promise<void>; // setSetting(ONBOARDING_KEY, new Date().toISOString())
export async function resetOnboarding(): Promise<void>;
```

- [ ] **Step 1: Write the failing tests** — `onboardingGate`: `{done:false, hasSession:false, hasCachedCourses:false}` → `{target:'welcome', markDone:false}`; `{done:false, hasSession:true, ...}` → `{target:'app', markDone:true}` (người dùng cũ); `{done:false, hasSession:false, hasCachedCourses:true}` → `{target:'login', markDone:true}`; `{done:true, hasSession:false}` → `{target:'login', markDone:false}`; `{done:true, hasSession:true}` → `{target:'app', markDone:false}`. `invitedNeedsServerStep(false)` → `true`, `(true)` → `false`.
- [ ] **Step 2: Run** `cd client && pnpm exec tsx --test src/settings/onboarding.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** (hàm thuần tách khỏi phần đọc SQLite để test không cần DB).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): first-run gate and device onboarding flag`

### Task 3: Dữ liệu Hôm nay từ SQLite và API

**Files:**
- Create: `client/src/db/today.repository.ts`, `client/src/features/today/load-today.ts`, `client/src/features/today/load-today.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `listCachedCourses()` (`client/src/db/course.repository.ts:93`); `listAllCards('DRAFT')` (`client/src/api/cards.ts:88`); `listTutorSessions({courseId})` (`client/src/api/tutor.ts:62`), `isTutorActive(status)` (`client/src/domain/tutor.ts:46`).
- Produces:
```ts
// today.repository.ts — SQL thuần, không logic
export async function getLocalTodayCounts(now: Date): Promise<Omit<TodayCounts, 'draftCards' | 'activeTutor'>>;
export async function getStudyDays(fromIso: string, toIso: string): Promise<StudyDayCount[]>; // gộp card_review_log, review_logs, photos.captured_local_date, capture_jobs.taken_at qua studyDaysFromTimestamps
// load-today.ts
export interface TodayRemote { listDrafts(): Promise<unknown[]>; listTutorSessions(courseId: string): Promise<Array<{ id: string; status: string }>> }
export async function loadRemoteCounts(courses: Array<{ id: string; title: string }>, remote: TodayRemote): Promise<Pick<TodayCounts, 'draftCards' | 'activeTutor'>>;
```
- `fullCourseWithoutDeck`: môn `mode = 'FULL'` không có dòng `deck_cache` và `deck_upload_jobs` theo `course_id`. `// shortcut: deck_cache chỉ đầy khi đã mở tuần của môn — có thể gợi ý tải tài liệu dù server đã có; nâng lên khi có API đếm deck theo môn.`
- `loadRemoteCounts`: dùng `Promise.allSettled`; lỗi `listDrafts` → `draftCards: null`; lỗi một môn tutor → bỏ qua môn đó; tối đa 5 môn gần nhất.

- [ ] **Step 1: Write the failing tests** — `load-today.test.ts`: remote ném lỗi ở cả hai hàm → `{draftCards: null, activeTutor: null}` (không throw); drafts trả 3 phần tử, môn B có phiên `WAITING_LEARNER` → `{draftCards: 3, activeTutor: {sessionId, courseTitle:'B'}}`; phiên `ENDED` → `activeTutor null`.
- [ ] **Step 2: Run** `cd client && pnpm exec tsx --test src/features/today/load-today.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `loadRemoteCounts` và `today.repository.ts`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5:** Trong `getProgressSnapshot` (`client/src/db/photo.repository.ts:150`), tập ngày đưa vào `calculateSoftStreak` lấy từ `getStudyDays` (ngày có ôn Card, ôn v1 hoặc ảnh) để chuỗi ngày học và lịch cùng định nghĩa; `weeklyReviewCount` gộp `review_logs` + `card_review_log` (giữ nếu đã gộp). Chạy `pnpm typecheck && pnpm test` ở gốc.
- [ ] **Step 6: Commit** `feat(client): load today counts from the device cache and the API`

### Task 4: Tab Hôm nay, token giao diện, sắp lại tab

**Files:**
- Create: `client/src/theme/tokens.ts`, `client/app/(tabs)/today.tsx`, `client/src/features/today/MonthCalendar.tsx`
- Move: `client/app/(tabs)/progress.tsx` → `client/app/progress.tsx` (route đẩy, đăng ký `Stack.Screen` trong `client/app/_layout.tsx`; đổi nhãn "Độ hiệu chỉnh" → "Tự đánh giá đúng", "Chuỗi mềm" → "Chuỗi ngày học", mỗi số có một dòng giải thích)
- Modify: `client/app/(tabs)/_layout.tsx` (thứ tự today·courses·capture·cards·review, `initialRouteName="today"`, icon `sun.max`/`sun.max.fill`), `client/app/index.tsx:21`, `client/app/login.tsx:75`, `client/app/settings.tsx:151`, `client/src/components/SettingsBackButton.tsx:7` (đổi `'/(tabs)/capture'` → `'/(tabs)/today'`), `client/src/i18n/en.json`

**Interfaces:**
- Consumes: Task 1, Task 3.
- Produces: `export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const; export const font = { caption: 13, body: 16, title: 20, hero: 34 } as const; export const radius = { sm: 8, md: 12, lg: 16 } as const; export const minTouch = 44;`

- [ ] **Step 1:** Viết `tokens.ts`, `MonthCalendar` (prop `{ year, month0, days: StudyDayCount[], onChangeMonth(delta: -1 | 1) }`, ô ngày có học hiện chấm + đậm số, `accessibilityLabel` "{ngày}: {n} lượt ôn, {m} ảnh"; nút tháng trước/sau ≥ 44 pt, không cho sang tháng tương lai).
- [ ] **Step 2:** Viết `today.tsx`: thẻ "Việc tiếp theo" (chữ + nút theo `NextAction.kind`: review → `/(tabs)/review`, drafts → `/(tabs)/cards`, confirm → `/(tabs)/capture`, upload → `/courses/[courseId]`, tutor → `/tutor/[sessionId]`, createCourse → `/courses/new`, capture → `/(tabs)/capture`); "Bắt đầu (n/5)" thu thành một dòng khi đủ 5; `MonthCalendar`; 4 số liệu + "Xem thêm" → `/progress`. Đọc local trước (`getLocalTodayCounts`, `getStudyDays`), rồi `loadRemoteCounts`; tải lại khi màn được focus.
- [ ] **Step 3:** Sửa tab layout, các redirect, chuỗi i18n.
- [ ] **Step 4: Run** `pnpm typecheck && pnpm test` ở gốc — Expected: pass (gồm test i18n).
- [ ] **Step 5: Commit** `feat(client): Today tab with next step, start checklist and month calendar`

### Task 5: Màn thiết lập lần đầu

**Files:**
- Create: `client/app/welcome.tsx` (bước 1 chọn nhánh + bước 2 địa chỉ server), `client/app/setup-ai.tsx` (bước 4), `client/src/features/onboarding/StepHeader.tsx` (thanh tiến trình 5 chấm + "Bỏ qua" tuỳ chọn)
- Modify: `client/app/index.tsx` (dùng `onboardingGate`; `hasCachedCourses` từ `listCachedCourses()`), `client/app/login.tsx:75` (sau đăng nhập: chưa có cờ → `/setup-ai`, có → `/(tabs)/today`), `client/app/courses/new.tsx` (param `onboarding=1`: một dòng giải thích 3 loại môn, nút "Bỏ qua"; tạo xong hoặc bỏ qua → `markOnboardingDone()` → `/(tabs)/today`), `client/app/settings.tsx` (mục "Xem lại hướng dẫn bắt đầu" → `resetOnboarding()` → `/welcome`), `client/app/_layout.tsx` (đăng ký route), `client/src/i18n/en.json`

**Interfaces:**
- Consumes: Task 2; `normalizeApiUrl`, `checkConnection`, `httpBlockedHint` (`client/src/settings/connection.ts:1,16,33`); `saveDeveloperSettings({enabled:true, apiUrl})` (`client/src/settings/developer.ts:22`); `getAiProvider`, `saveAiProvider({provider:'APPLE_ON_DEVICE'})`, `deleteAiProvider()` (`client/src/api/ai-provider.ts`); `appleAiAvailability('ON_DEVICE')` (`client/src/platform/apple-llm.ts:18`).
- Hành vi chốt:
  - Bước 2: "Kiểm tra kết nối" gọi `checkConnection`; thành công → lưu, sang `/login`; thất bại → lời dễ hiểu + `httpBlockedHint` + gợi ý "Kiểm tra Tailscale đã bật trên cả hai máy". Nút "Dùng địa chỉ mặc định" chỉ hiện khi `HAS_BUILD_API_URL`. Nhánh "được mời" bỏ bước 2 khi `!invitedNeedsServerStep(HAS_BUILD_API_URL)`.
  - Bước 4: "Trên máy" chỉ hiện khi `available`; "Server lo" chỉ hiện khi `getAiProvider().source === 'SYSTEM'` (chọn → nếu `source === 'USER'` thì `deleteAiProvider()`); "Khoá API của tôi" → `router.push('/ai-provider')` rồi quay lại bước 5. "Bỏ qua" → bước 5.

- [ ] **Step 1:** Viết `StepHeader`, `welcome.tsx`, `setup-ai.tsx` theo hành vi trên (chữ tiếng Việt qua `t()`, nút ≥ 44 pt, nhãn trợ năng).
- [ ] **Step 2:** Sửa `index.tsx`, `login.tsx`, `courses/new.tsx`, `settings.tsx`, `_layout.tsx`, `en.json`.
- [ ] **Step 3: Run** `pnpm typecheck && pnpm test` ở gốc — Expected: pass.
- [ ] **Step 4: Commit** `feat(client): first-run setup with server, sign-in, AI and first course`

### Task 6: Kiểm chứng trên Simulator và tài liệu

**Files:**
- Modify: `docs/status.md` (mục 1 hiện trạng + số test mới, mục 3 giả định ở spec §4, lịch sử Đợt 17, dòng Graphify: cần dựng lại code-only vì thêm screen/feature), `docs/architecture.md` (luồng mở app + tab), `docs/agent-rules.md` không đổi.

- [ ] **Step 1:** Release build trên iOS Simulator theo `docs/development.md` mục 6 (xoá app để có lần mở đầu). Chụp: welcome (2 nhánh), bước server khi lỗi và khi thành công, đăng nhập, bước AI, môn đầu, Hôm nay trống, Hôm nay có dữ liệu (thẻ đến hạn, lịch có ngày ôn), Cài đặt → "Xem lại hướng dẫn bắt đầu".
- [ ] **Step 2:** Đối chiếu checklist "Before Delivering App UI" trong `.claude/skills/ui-ux-pro-max/references/pro-rules.md`; sửa chỗ trượt, chạy lại `pnpm typecheck && pnpm test`.
- [ ] **Step 3:** Cập nhật tài liệu; `git diff` rà toàn bộ.
- [ ] **Step 4: Commit** `docs: record dot17 first-run setup and the Today tab`
