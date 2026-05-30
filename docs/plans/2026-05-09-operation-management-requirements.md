# Operation Management Requirements Implementation Plan

> **For Claude/Codex:** Use `Executing Plans` / `executing-plans` to implement this plan task-by-task. At the start and end of each task, use `task-skill-reuse-loop` to pick only relevant skills and update reusable project skills when the work fixes a recurring trap.

**Goal:** Turn the approved demand update into a phased implementation path for product/customer management, monitoring/personnel management, archive search, workflow/SOP generation, and dense no-hero UI.

**Architecture:** Keep the current single Vue 3 + Pinia frontend and Node/Express backend. Extend the existing PR management JSON-backed APIs first, then split large UI surfaces into smaller components only when implementation starts. Preserve existing page keys and API routes where possible, while introducing compatibility aliases for renamed modules.

**Tech Stack:** Vue 3, Pinia, Vite, Node/Express `backend/server.mjs`, JSON persistence under PR management data directory, existing `/api/pr/*`, `/api/v1/files/*`, `/api/sop/generate`, and Cloudflare Pages/GitHub deployment.

---

## 0. Ground Rules For All Implementers

- Treat hard-coded historical paths such as `D:\git\neirong-yunying` as placeholders. Always resolve the current repo with `git rev-parse --show-toplevel` and substitute `<repo>` before running commands.
- Do not start by redesigning everything. Preserve working product/customer/staff/schedule CRUD and extend data shapes carefully.
- Do not remove old page keys immediately. Keep aliases so existing links still work: `monitoring`, `doc-editor`, `training-vault`, `sop-engine`.
- Use `PROJECT_CONTEXT.md` as the current deployment rule. Under the current Cloudflare Pages flow, run `npm run build` for frontend verification but do not commit `wechat-mp-rpa-ui/dist`; mirror built output only when a local/shared runtime refresh is explicitly required.
- Do not touch unrelated historical noise files: `commit-msg.txt`, `git-err.txt`, `git-out.txt`, `cloudflare/neirong-yunying-dist.zip`.
- Use small commits by phase/task. Each commit should be reversible.
- After every frontend task, run `npm run build` from `<repo>\wechat-mp-rpa-ui`, where `<repo>` is `git rev-parse --show-toplevel`.
- After backend route/data changes, run syntax check with `node --check backend/server.mjs`.
- If Chinese marker checks are needed in PowerShell, use Node scripts with Unicode escapes instead of raw Chinese strings to avoid encoding false negatives.

---

## 1. Final Module Decisions Pending User Review

Before implementation, confirm these labels. If the user does not respond, use the recommended option.

| Decision | Options | Recommended Default |
|---|---|---|
| Rename `舆情监测` | `监测管理` / `人员管理` | `监测管理` |
| Rename `SOP 引擎` | `SOP 引擎` / `流程引擎` / `AI 流程引擎` | `AI 流程引擎` |
| Schedule warning threshold | Warn at continuous 2 early-late shifts / warn after more than 2 | Warn at `>= 2` |
| Feishu schedule sync P0 scope | Copy/paste + export / direct API write | Copy/paste + export first |
| Attendance actual data source | Manual / Excel import / Feishu API | Excel/CSV import first |
| Product library storage | Real folders / logical folders | Logical folders |

---

## 2. Current Code Map

### Backend

- `D:\git\neirong-yunying\backend\server.mjs`
- Existing PR APIs:
- `GET/POST/PUT/DELETE /api/pr/products`
- `GET/POST/PUT/DELETE /api/pr/customers`
- `GET/POST/PUT/DELETE /api/pr/staff`
- `GET /api/pr/schedule`
- `PUT /api/pr/schedule`
- Existing file APIs:
- `GET /api/v1/files`
- `POST /api/v1/files/upload`
- `DELETE /api/v1/files/:id`
- Existing AI/SOP APIs:
- `POST /api/sop/generate`
- `POST /api/ai/chat`
- `POST /api/v1/ai/extract`

### Frontend

- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\stores\workspace.js`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\layout\AppSidebar.vue`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\DashboardOperation.vue`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopKanban.vue`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopEngine.vue`
- `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\FilesView.vue`

---

## 3. Data Model Target

### Product

```js
{
  id: "product_xxx",
  name: "",
  type: "",
  status: "active",
  mainFunctions: [],
  price: { amount: null, currency: "CNY", billingCycle: "", note: "" },
  quoteFileIds: [],
  library: {
    introFileIds: [],
    quoteFileIds: [],
    followUpFileIds: [],
    issueFileIds: []
  },
  salesIssues: [
    { id: "", title: "", scenario: "", customerId: "", solution: "", owner: "", status: "open", createdAt: "" }
  ],
  updatedAt: ""
}
```

### Customer

```js
{
  id: "customer_xxx",
  name: "",
  status: "potential",
  owner: "",
  contactName: "",
  contactPhone: "",
  products: [],
  productRelations: [
    {
      productId: "",
      lifecycleStatus: "potential",
      usageStatus: "unknown",
      trialStart: "",
      trialEnd: "",
      purchaseNeeds: ["product"],
      renewalIntent: "",
      feedback: ""
    }
  ],
  contracts: [
    {
      id: "",
      productIds: [],
      periodType: "year",
      startDate: "",
      endDate: "",
      amount: null,
      serviceItems: [],
      paymentStatus: ""
    }
  ],
  followUpRecords: [
    { id: "", owner: "", contactDate: "", feedback: "", nextAction: "", intent: "", productId: "" }
  ],
  updatedAt: ""
}
```

### Staff

```js
{
  id: "staff_xxx",
  name: "",
  position: "",
  department: "",
  entryDate: "",
  probationDate: "",
  status: "active",
  strengths: [],
  focusAreas: [],
  capableModules: [],
  workStatus: {},
  direction: {
    personalWish: "",
    managerExpectation: "",
    nextReviewDate: ""
  },
  onboarding: {
    trainingStatus: "",
    adaptationStatus: "",
    abilityMatch: "",
    proposedRole: ""
  },
  issues: [
    { id: "", date: "", type: "", description: "", impact: "", resolution: "", performanceImpact: "" }
  ],
  attendance: {},
  performance: {}
}
```

### Schedule

```js
{
  id: "schedule_xxx",
  scheduleType: "monitoring",
  weekStart: "",
  summary: "",
  days: [
    {
      date: "",
      shifts: [
        { id: "early_late_1", name: "早晚班 1", shiftType: "earlyLate", staffId: "", staffName: "", role: "", notes: "" },
        { id: "day_1", name: "白班 1", shiftType: "day", staffId: "", staffName: "", role: "", notes: "" }
      ]
    }
  ],
  warnings: []
}
```

### Archive File Index

```js
{
  id: "file_index_xxx",
  fileId: "",
  name: "",
  module: "archive",
  relatedObjectType: "",
  relatedObjectId: "",
  tags: [],
  text: "",
  summary: "",
  keywords: [],
  indexedAt: ""
}
```

---

## Phase 0: Naming And Navigation Compatibility

**Goal:** Rename confusing modules without breaking existing page keys.

### Task 0.1: Update navigation labels with compatibility

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\stores\workspace.js`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\layout\AppSidebar.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\layout\BottomNavBar.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\App.vue`

**Steps:**
1. Keep page keys unchanged: `monitoring`, `doc-editor`, `training-vault`, `sop-engine`.
2. Change visible labels:
   - `舆情监测` -> `监测管理`
   - `在线文档` -> `个人文档库`
   - `培训文档库` -> `档案库`
   - `SOP 引擎` -> `AI 流程引擎`
3. Update comments in `App.vue` to match new names.
4. Search for old visible labels and update user-facing text where safe.

**Verification:**

```powershell
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

Expected: build passes.

**Commit:**

```powershell
git add wechat-mp-rpa-ui/src/stores/workspace.js wechat-mp-rpa-ui/src/components/layout/AppSidebar.vue wechat-mp-rpa-ui/src/components/layout/BottomNavBar.vue wechat-mp-rpa-ui/src/App.vue
git commit -m "feat: rename operation modules"
```

### Task 0.2: Add explanatory copy for AI Workflow Engine

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopEngine.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopKanban.vue`

**Steps:**
1. Change the hero title to `AI 流程引擎`.
2. Add one clear sentence: `把上传文档、飞书资料和工作经验转成 SOP，再一键拆成任务看板。`
3. Keep internal variable names unchanged unless easy and safe.
4. Do not alter `POST /api/sop/generate`.

**Verification:**

```powershell
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

Expected: build passes, page still imports.

---

## Phase 1: P0 Backend Data Shape Extensions

**Goal:** Extend existing JSON-backed APIs to persist all P0 fields before major UI changes.

### Task 1.1: Extend normalization for products

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`

**Steps:**
1. Locate `shapePrRecord(kind, item, options)` and product-specific normalization.
2. Add safe default fields to products:
   - `library`
   - `quoteFileIds`
   - `salesIssues`
   - preserve existing `mainFunctions`, `price`, `status`.
3. Ensure existing product JSON missing these fields still loads.
4. Do not introduce a new database.

**Verification:**

```powershell
cd D:\git\neirong-yunying
node --check backend/server.mjs
```

Expected: no syntax error.

### Task 1.2: Extend normalization for customers

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`

**Steps:**
1. Add customer fields:
   - `productRelations`
   - `contracts`
   - richer `followUpRecords`
   - `owner`
   - lifecycle-compatible `status`.
2. Keep existing `products`, `isTrial`, `trialEndDate`, `renewalIntent` compatibility.
3. Add mapping so old customer records still render correctly.

**Verification:**

```powershell
cd D:\git\neirong-yunying
node --check backend/server.mjs
```

Expected: no syntax error.

### Task 1.3: Extend normalization for staff and schedule

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`

**Steps:**
1. Add staff fields:
   - `probationDate`
   - `strengths`
   - `focusAreas`
   - `capableModules`
   - `direction`
   - `onboarding`
   - `issues`
2. Add schedule fields:
   - `days`
   - `warnings`
   - keep old `shifts` compatibility.
3. Add a helper to generate a 7-day by 8-shift default schedule when creating a new schedule if no `days` is provided.

**Verification:**

```powershell
cd D:\git\neirong-yunying
node --check backend/server.mjs
```

Expected: no syntax error.

### Task 1.4: Add archive index API skeleton

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`

**Routes:**
- `GET /api/archive/index`
- `POST /api/archive/index/rebuild`
- `GET /api/archive/search?q=...`

**Steps:**
1. Store index in JSON under the same workspace data area used by file APIs.
2. MVP search can be plain substring search across indexed `text`, `summary`, and `keywords`.
3. Return file id, name, matched snippet, and score.
4. Do not call AI yet in this task.

**Verification:**

```powershell
cd D:\git\neirong-yunying
node --check backend/server.mjs
```

Expected: no syntax error.

**Commit for Phase 1:**

```powershell
git add backend/server.mjs
git commit -m "feat: extend operation data models"
```

---

## Phase 2: P0 Product And Customer UI

**Goal:** Make product/customer screens carry the new fields and show the product-customer matrix.

### Task 2.1: Split product/customer helpers inside PrManagementWorkbench

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Steps:**
1. Add helper functions:
   - `createEmptyProductLibrary()`
   - `createEmptySalesIssue()`
   - `createEmptyContract()`
   - `createEmptyProductRelation()`
   - `createEmptyFollowUpRecord()`
2. Use these in `createEmptyProduct()` and `createEmptyCustomer()`.
3. Keep existing fields so old saved data does not vanish.

**Verification:**

```powershell
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

Expected: build passes.

### Task 2.2: Product detail adds four required material sections

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**UI Requirements:**
- Product introduction files.
- Quote files.
- Customer follow-up files.
- Sales issue/solution records.

**Steps:**
1. In the product edit panel, add a `产品资料库` block with four cards.
2. Each card should show count/status first.
3. Add simple text/file-id inputs for MVP; do not build full upload integration in this task.
4. Add sales issue rows with fields: problem, scenario, solution, status.

**Verification:**
- Create/edit product locally.
- Confirm the four sections remain after save/reload.
- Run build.

### Task 2.3: Customer detail adds lifecycle and contract fields

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**UI Requirements:**
- Customer lifecycle status.
- Product usage status.
- Trial start/end.
- Purchase needs.
- Contracts with amount, period, service items.
- Follow-up records with owner, date, feedback, next action.

**Steps:**
1. Add lifecycle status options: potential, pendingContact, pendingSign, trial, signed, lost.
2. Add product relation editor below existing product chips.
3. Add contract block.
4. Add follow-up record block.
5. Preserve existing `followUpRecords` display and save behavior.

**Verification:**
- Create a customer with product relation, trial date, contract, follow-up.
- Save and reload.
- Run build.

### Task 2.4: Add product-customer matrix

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Steps:**
1. Add computed `productCustomerMatrix`.
2. For each product, count:
   - signed
   - trial
   - intent/potential
   - pending contact
   - actual usage
3. Show a compact table above product list.
4. Use existing CSS classes where possible.

**Verification:**
- Matrix updates when customer product relations change.
- Run build.

**Commit for Phase 2:**

```powershell
git add wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue
git commit -m "feat: add product customer management fields"
```

---

## Phase 3: P0 Monitoring Schedule MVP

**Goal:** Replace basic schedule editing with a clearer weekly 7-day by 8-shift board.

### Task 3.1: Create shift template helpers

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`
- Optionally create: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\scheduleUtils.js`

**Steps:**
1. Add `DEFAULT_SHIFT_TEMPLATES` with 3 early-late shifts and 5 day shifts.
2. Add `createWeeklyScheduleDays(weekStart)`.
3. Add compatibility function to convert old `schedule.shifts` to new `days`.

**Verification:**
- New schedule creates 7 days and 8 shifts per day.
- Run build.

### Task 3.2: Create ScheduleBoard component

**Files:**
- Create: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\ScheduleBoard.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Steps:**
1. `ScheduleBoard` props:
   - `modelValue`
   - `staff`
   - `readonly`
2. Render staff pool on the left.
3. Render 7 day columns with 8 shift cells.
4. Implement native drag/drop:
   - drag staff chip
   - drop into shift cell
   - emit updated schedule.
5. Also allow manual input fallback for accessibility.

**Verification:**
- Drag a staff chip into a shift cell.
- Save schedule.
- Reload and see assignment.
- Run build.

### Task 3.3: Export schedule

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Routes:**
- `GET /api/pr/schedule/export?weekStart=YYYY-MM-DD&type=monitoring`

**Steps:**
1. Backend returns CSV with UTF-8 BOM for Excel compatibility.
2. Columns: date, shift name, shift type, staff, role, notes.
3. Frontend adds `导出 Excel/CSV` button.
4. Add `复制到飞书` button that copies tab-separated text to clipboard.

**Verification:**
- Download opens in Excel.
- Copy/paste into Feishu table keeps columns.
- Run `node --check backend/server.mjs`.
- Run build.

**Commit for Phase 3:**

```powershell
git add backend/server.mjs wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue
git commit -m "feat: add weekly drag schedule board"
```

---

## Phase 4: P0/P1 Attendance And Staff Management

**Goal:** Make staff management useful for attendance, onboarding, issues, and role planning.

### Task 4.1: Extend staff edit UI

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Fields:**
- probationDate
- strengths
- focusAreas
- capableModules
- direction.personalWish
- direction.managerExpectation
- onboarding.trainingStatus
- onboarding.adaptationStatus
- onboarding.abilityMatch
- onboarding.proposedRole
- issues

**Verification:**
- Save and reload staff with new fields.
- Run build.

### Task 4.2: Add attendance report generator

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`
- Optionally create: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\AttendanceReport.vue`

**Routes:**
- `POST /api/pr/attendance/generate`
- `GET /api/pr/attendance?month=YYYY-MM`

**Steps:**
1. Generate report from saved schedules and staff list.
2. MVP actual attendance is manually editable or imported later.
3. Include scheduledDays, actualDays, restDays, legalWorkDays.
4. Add UI in `监测管理` tab.

**Verification:**
- Generate month report.
- Edit actual days.
- Save/reload.
- Run backend check and frontend build.

### Task 4.3: Add staff issue statistics

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Steps:**
1. Add issue rows on staff detail.
2. Add aggregate issue count in staff list.
3. Add performance impact note. Do not calculate salary.

**Verification:**
- Add issue and see count update.
- Run build.

**Commit for Phase 4:**

```powershell
git add backend/server.mjs wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue
git commit -m "feat: add attendance and staff issue management"
```

---

## Phase 5: P1 Schedule Rule Engine

**Goal:** Give immediate warnings during scheduling.

### Task 5.1: Implement schedule validation helpers

**Files:**
- Create or modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\scheduleUtils.js`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\ScheduleBoard.vue`

**Rules:**
- Continuous early-late shifts `>= 2`.
- Continuous rest days `>= 3`.
- Same shift type per week `>= 3`.

**Steps:**
1. Implement pure function `validateSchedule(scheduleDays, staffList)`.
2. Return warning objects with `staffId`, `rule`, `message`, `severity`.
3. Show warning toast/panel after drop.
4. Save warnings with schedule.

**Verification:**
- Assign one staff to early-late shifts on two consecutive days.
- Warning appears immediately.
- Run build.

### Task 5.2: Add warning summary to task board

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopKanban.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\PrManagementWorkbench.vue`

**Steps:**
1. Convert high-severity schedule warning into task board recommendations.
2. Do not auto-create persistent cards unless user clicks `同步到任务看板`.

**Verification:**
- Warning appears in management page.
- User can create a task from warning.

**Commit for Phase 5:**

```powershell
git add wechat-mp-rpa-ui/src/components/scene-operation/scheduleUtils.js wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue
git commit -m "feat: add schedule warning engine"
```

---

## Phase 6: P1 Archive Library AI And Cross-Document Search

**Goal:** Upgrade `档案库` from upload storage to searchable work knowledge.

### Task 6.1: Rename archive UI and add classification

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\FilesView.vue`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\stores\workspace.js`

**Steps:**
1. Show page title `档案库`.
2. Add filters: module, tag, file type.
3. Add metadata fields on upload: module and related object optional.

**Verification:**
- Upload still works.
- Filters do not break existing file list.

### Task 6.2: Build local text index

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`

**Steps:**
1. Implement `/api/archive/index/rebuild`.
2. Extract text from simple text-like files first. For PDFs/Office files, use existing parsed text if available; otherwise mark as unindexed.
3. Store index JSON.

**Verification:**
- Rebuild returns indexed count.
- Search returns snippets.
- `node --check backend/server.mjs`.

### Task 6.3: Add archive search UI

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\FilesView.vue`

**Steps:**
1. Add search input above file list.
2. Call `/api/archive/search?q=...`.
3. Display file name, matched snippet, and open/copy actions.
4. Do not replace the existing file list.

**Verification:**
- Search keyword returns matching snippets.
- Copy snippet works.
- Run build.

### Task 6.4: Add AI summary persistence

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\FilesView.vue`

**Steps:**
1. Reuse configured AI endpoint; do not expose API key in frontend.
2. Add action `生成摘要`.
3. Persist summary/keywords to archive index.
4. Show “已生成” state after refresh.

**Verification:**
- Summary persists after refresh.
- Run backend check and frontend build.

**Commit for Phase 6:**

```powershell
git add backend/server.mjs wechat-mp-rpa-ui/src/components/FilesView.vue wechat-mp-rpa-ui/src/stores/workspace.js
git commit -m "feat: add archive search and summaries"
```

---

## Phase 7: P0/P1 Dense UI Without Hero Bloat

**Goal:** Match the latest user preference: no big image/hero blocking work.

### Task 7.1: Compress DashboardOperation hero

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\DashboardOperation.vue`

**Steps:**
1. Reduce hero height.
2. Put top category chips/buttons in the first viewport.
3. Surface task counts, product-customer matrix summary, and schedule warnings.
4. Keep 3D/visual components lower on the page or collapsed behind “查看态势”.

**Verification:**
- On 1920x1080, first screen shows navigation, categories, and actionable data without scrolling.
- Run build.

### Task 7.2: Compress task board header

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\components\scene-operation\SopKanban.vue`

**Steps:**
1. Reduce top mission panel.
2. Keep priority filters and view toggles visible.
3. Do not remove task board functionality.

**Verification:**
- First viewport shows kanban/table/calendar controls.
- Run build.

### Task 7.3: Add shared compact section pattern

**Files:**
- Modify: `D:\git\neirong-yunying\wechat-mp-rpa-ui\src\style.css`

**Steps:**
1. Add reusable classes for compact headers if not already present.
2. Do not override dense editors globally.
3. Respect mobile breakpoints.

**Verification:**
- Operation dashboard, task board, and management workbench remain readable.

**Commit for Phase 7:**

```powershell
git add wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue wechat-mp-rpa-ui/src/style.css
git commit -m "feat: compact operation workspace layout"
```

---

## Phase 8: P2 Later Enhancements

Only start after P0 and P1 are accepted.

### Task 8.1: Holiday duty rotation

**Files:**
- Modify: `D:\git\neirong-yunying\backend\server.mjs`
- Modify/Create schedule UI components.

**Goal:** Recommend holiday duty based on previous holiday rest/duty frequency.

### Task 8.2: Personal development direction

**Files:**
- Modify staff UI.

**Goal:** Track personal wish, manager expectation, and next review date.

### Task 8.3: Single-document refinement variants

**Files:**
- Modify `FilesView.vue`
- Modify backend AI endpoints.

**Goal:** Generate concise, execution, and report versions for one file.

---

## 9. Suggested Execution Order

1. Phase 0: Naming and copy. Low risk, fixes user confusion immediately.
2. Phase 1: Backend data shape. Needed before UI fields.
3. Phase 2: Product/customer UI and matrix. Highest business value.
4. Phase 3: Schedule MVP. Highest operational value.
5. Phase 4: Attendance/staff issues. Completes personnel management.
6. Phase 5: Rule engine. Adds smart reminders.
7. Phase 6: Archive AI/search. Valuable but depends on file parsing stability.
8. Phase 7: Dense UI pass. Can be interleaved after major UI surfaces exist.
9. Phase 8: P2 intelligence.

---

## 9bis. Next Increment (locked 2026-05-17)

Audited gaps recorded in `task-reports/2026-05-17-requirements-gap-audit.md`. The user has approved the following P0 sequence as the next increment, executed in order:

1. **A05 quote versioning** — extend product `price` to `{amount, currency, billingCycle, note, version, validFrom, validUntil}`; backend `shapePrRecord` adds defaults; UI shows current version + history rows. Backend file: `backend/server.mjs`. Frontend file: `wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue`.
2. **B05 contract service items multi-row** — frontend currently edits only `serviceItems[0]`; switch to add/remove rows. Same workbench file.
3. **A04 customer-facing intro export** — add `导出客户版介绍` action that produces a markdown/plain text snippet from `mainFunctions` + `price.note`. No new backend route required for MVP (client-side compose + clipboard).
4. **A09 usage frequency 5-tier** — extend `usageStatusOptions` to: `notProvisioned`, `provisionedUnused`, `lowUsage`, `normalUsage`, `highUsage`. Map old values (`unknown`/`trial`/`active`/`using`) at normalize time so existing JSON survives.
5. **E04 archive AI summary persistence** — add `POST /api/archive/summarize` reusing the configured AI client, persist `summary`/`keywords` into the existing `archive-index.json`, surface a `生成摘要` button in `wechat-mp-rpa-ui/src/components/FilesView.vue` and show "已生成" pill after refresh.
6. **F01 hero compression** — `wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue` first viewport must show task counts + product-customer matrix summary + monitoring warnings without scrolling on 1920x1080. ParticleField/SentimentTerrain/CustomerForceGraph remain available behind a "查看 3D 态势" toggle.

Constraints:

- One commit per increment, message prefix matches existing style (`feat:` / `chore:` / `docs:`).
- Each increment runs the verification block in section 10 before commit.
- Do not start increment N+1 if increment N has not pushed cleanly to `origin/master`.

### D10 split decision

Operations workbench keeps a single page key `monitoring`. The split is implemented as **internal tabs inside `PrManagementWorkbench.vue`**, not new sidebar entries. Tabs:

- 监测排班 (existing schedule + warnings)
- 考勤报表 (existing attendance, lifted out of `monitoring` mixed view)
- 人员档案 (existing staff cards)
- 问题统计 (existing `staff.issues` aggregated)

Reasons: avoids touching `stores/workspace.js` page-key contract; preserves existing routes; lets the user collapse decorative copy without renaming sidebar labels again.

### F03 top-category coverage

DashboardOperation top categories must include all five: 任务看板 / 产品管理 / 客户管理 / 监测管理 / 危机响应. `CrisisRadar.vue` already exists; the dashboard category card routes to it via existing `activePage = 'crisis-radar'` (verify the page key in `stores/workspace.js` before wiring).

### Excluded from this increment

- B08-B11 (sales analytics/funnel) — deferred to a separate analytics phase to avoid mixing data-shape changes with UI work.
- C01/C08/C10 schedule UX polish — bundled in Phase 5 follow-up.
- D01 cron + D03 Excel attendance import — needs ops decision on schedule storage location, deferred.
- All G-series UI polish except those that fall out naturally from F01.

---

## 10. Final Verification Before Release

Run these after each phase:

```powershell
cd D:\git\neirong-yunying
git diff --check
node --check backend/server.mjs
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

For deployment:

```powershell
cd D:\git\neirong-yunying
git status -sb
git push origin master
```

Expected:

- `master` pushes to GitHub.
- Cloudflare Pages builds from `wechat-mp-rpa-ui`.
- Public site updates after Pages deploy completes.

---

## 11. Handoff Notes For Other AI Agents

- This plan is authoritative for the demand update.
- Do not reintroduce old labels unless maintaining compatibility in code comments or page keys.
- Do not implement direct Feishu schedule API before export/copy MVP is accepted.
- Do not replace current JSON persistence with a new database unless explicitly approved.
- Do not make the workbench more decorative at the cost of first-screen information density.
- If a task reveals a reusable workflow or repeated bug, update a project skill under `C:\Users\Administrator\.codex\skills`.
