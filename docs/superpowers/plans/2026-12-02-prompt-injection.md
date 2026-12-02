# Prompt Injection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace chat-message insertion with a per-character-linked extension prompt that carries the shared system's data plus one-turn action reminders.

**Architecture:** `src/prompt.js` holds pure functions (prompt text, reminder lifecycle) plus a small bridge that talks to `SillyTavern.getContext()` (`setExtensionPrompt`, `extensionSettings`, events). `src/panel.js` (now hand-maintained) reports actions through `host.reportAction(...)` and state saves through `host.writeStored(state)`; `index.js` wires the bridge into `host`.

**Tech Stack:** Browser ES modules, SillyTavern extension API, `node:test` for pure-function tests.

**Spec:** `docs/superpowers/specs/2026-12-02-prompt-injection-design.md`

## Global Constraints

- One shared system state (`extension_settings.nailong_system_panel`); link flag per character in `extension_settings.nailong_system_panel_links[<name2>]`.
- Injection: `setExtensionPrompt('nailong_system_panel', text, 1, 4)`; empty string when unlinked or no character chat open.
- Prompt header line exactly `[Hệ thống - <system.name || 'Bảng Hệ Thống'>]`; reminders under `[Lời nhắc cho AI]`.
- No exclusive-function `html` in prompt. No writes to chat messages, no textarea pre-fill.
- Reminder lifetime: kept through the next AI reply incl. swipes/regenerations; dropped on the user's following `MESSAGE_SENT`.

## Review Focus

- Switching chat/character: prompt must follow the new character's link flag immediately (CHAT_CHANGED) — test `bridge follows link per character`.
- Group chat / no character (`name2` empty): no injection, toggle disabled — test `no character key -> empty prompt`.
- Empty system (not initialized): no injection even if linked — test `uninitialized state -> empty prompt`.
- Reload with pending reminders: reminders persist in settings — test `queue round-trips through JSON`.
- Starting several tasks in a row: one reminder line listing each task, not overwritten — test `multiple task starts accumulate`.

---

### Task 1: Pure prompt builder and reminder queue

**Files:**
- Create: `src/prompt.js`
- Create: `test/prompt.test.mjs`
- Create: `package.json` (`{"type":"module","private":true,"scripts":{"test":"node --test test/"}}`)

**Interfaces:**
- Produces:
  - `buildSystemPrompt(state, userName: string, reminders: Reminder[]) -> string` — returns `''` when `!state.initialized`.
  - `type Reminder = { kind: 'task-start'|'task-done'|'buy'|'use'|'draw'|'decompose'|'excl', text: string, sentAt: number|null }`
  - `addReminder(list, kind, text) -> Reminder[]` (new array, `sentAt: null`)
  - `onUserMessageSent(list) -> Reminder[]` — reminders with `sentAt === null` get `sentAt = 1` (armed for this turn); reminders already armed are dropped.

- [ ] **Step 1: Write failing tests** in `test/prompt.test.mjs`:
  - `header and points`: state `{initialized:true, system:{name:'Siêu Cấp Sinh Tồn', purpose:'P', summary:'S'}, points:1500, exclusiveFunctions:[{icon:'🧭',name:'Siêu Sinh Tồn',desc:'Dò tìm',html:'<div>x</div>'}], inventory:[{name:'Hạt',category:'Tiêu hao',rarity:'Thường',desc:'Chữa'},{name:'Hạt',category:'Tiêu hao',rarity:'Thường',desc:'Chữa'}], tasks:[{name:'T1',goal:'G',reward:50,status:'doing'},{name:'T2',status:'todo'}]}` with user `'An'` → starts with `[Hệ thống - Siêu Cấp Sinh Tồn]`, contains `Ký chủ: An · Điểm: 1500`, `- 🧭 Siêu Sinh Tồn: Dò tìm`, `- Hạt ×2 (Tiêu hao, Thường): Chữa`, `- T1 — Mục tiêu: G — Thưởng: 50 điểm`, does not contain `T2`, does not contain `<div>`.
  - `uninitialized state -> empty prompt`.
  - `reminders section`: with one reminder text `'X'` → contains `[Lời nhắc cho AI]` and `- X`; with none → no `[Lời nhắc cho AI]`.
  - `multiple task starts accumulate`: two `addReminder(…,'task-start',…)` → both texts present.
  - `lifecycle`: add → `onUserMessageSent` → still 1 (armed) → `onUserMessageSent` → 0; a reminder added after arming survives the second send armed.
  - `queue round-trips through JSON`.
- [ ] **Step 2: Run** `npm test` — expect FAIL (module missing).
- [ ] **Step 3: Implement** `src/prompt.js` pure functions. Inventory groups identical `name+category+rarity` into `×count`; sections with no entries are omitted; task line includes item reward as `· <itemReward>` when present. Reminder section ends with: `Hãy thể hiện các sự kiện trên một cách tự nhiên trong chính văn của lượt trả lời này.`
- [ ] **Step 4: Run** `npm test` — expect PASS.
- [ ] **Step 5: Commit** `feat: pure system prompt builder and reminder queue`.

### Task 2: Bridge to SillyTavern (link flag, injection, events)

**Files:**
- Modify: `src/prompt.js` (add bridge)
- Modify: `test/prompt.test.mjs`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `createPromptBridge(getCtx: () => Ctx, readState: () => object) -> { isLinked(): boolean, setLinked(on: boolean): void, canLink(): boolean, report(kind, text): void, refresh(): void, onChange(cb): void, dispose(): void }`
  - `canLink()` false when `getCtx().name2` empty or `groupId` set.
  - `refresh()` calls `ctx.setExtensionPrompt('nailong_system_panel', text, 1, 4)`.
  - Reminders stored in `extensionSettings.nailong_system_panel_reminders`; saved with `saveSettingsDebounced`.
  - Listens: `CHAT_CHANGED` → refresh + notify `onChange`; `MESSAGE_SENT` → `onUserMessageSent` + refresh.
  - `report()` when not linked: no reminder stored (nothing would see it).

- [ ] **Step 1: Write failing tests** with a fake ctx (records `setExtensionPrompt` calls, fake `eventSource.on/removeListener`, `event_types {CHAT_CHANGED, MESSAGE_SENT}`): `bridge follows link per character` (link 'A', switch `name2` to 'B', fire CHAT_CHANGED → last injected text `''`; switch back → non-empty); `no character key -> empty prompt`; `report then two MESSAGE_SENT clears reminder`; `report while unlinked stores nothing`.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement** `createPromptBridge`.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `feat: prompt bridge with per-character link and chat events`.

### Task 3: Wire panel actions and link toggle; drop build script

**Files:**
- Modify: `src/panel.js` — `insertIntoChat` (≈1761), task start (≈1219), `completeTask` (≈1239), buy (≈1334), use (≈1386), draw (≈1438), decompose (≈1481), excl (≈1622), `renderMain` top bar (≈1034), `saveState` (≈165), header banner.
- Modify: `index.js` — create bridge, extend `host`, settings-drawer checkbox.
- Delete: `scripts/build-from-script.mjs`
- Modify: `README.md`, `manifest.json` (version `1.1.0`)

**Interfaces:**
- Consumes: `createPromptBridge` (Task 2).
- Produces on `host`: `reportAction(kind, text)`, `isLinked()`, `canLink()`, `setLinked(on)`, `onLinkChange(cb)`.

- [ ] **Step 1:** Replace `insertIntoChat(title, detail, kind)` body with `host.reportAction(kind || 'buy', title + (detail ? '\n' + detail : '')); return true;` and remove the now-unused chat-write/textarea code. Task start: one call per started task with kind `'task-start'`, text `Người chơi vừa nhận nhiệm vụ「<name>」— Mục tiêu: <goal>`. Add in `completeTask`: kind `'task-done'`, text `Người chơi đã hoàn thành nhiệm vụ「<name>」, nhận <reward> điểm<· itemReward>`.
- [ ] **Step 2:** In `saveState`, after writing, the bridge refresh happens via `host.writeStored` (index.js calls `bridge.refresh()` there).
- [ ] **Step 3:** Top bar in `renderMain`: add `<span class="nlsp-icon" id="nlsp-link" title="Liên kết thẻ nhân vật">🔗</span>` styled on/off (`opacity:.45` when off); click → `host.setLinked(!host.isLinked())`, toast `Đã bật/tắt liên kết với <name2>`; disabled with toast `Chỉ liên kết được khi đang chat với một nhân vật` when `!host.canLink()`. Re-render the icon on `host.onLinkChange`.
- [ ] **Step 4:** Settings drawer in `index.js`: checkbox `Liên kết thẻ nhân vật hiện tại (<name2>)`, synced via `onLinkChange`.
- [ ] **Step 5:** Delete build script; README: replace "Rebuild" section with "Prompt injection" section (what is injected, link toggle, reminder lifetime); remove "Bảng hệ thống ghi vào chat" wording. Bump manifest to `1.1.0`.
- [ ] **Step 6: Verify** `npm test` PASS; `node --check src/panel.js index.js src/prompt.js`; manifest validator `pass: true`; `grep -n "send_textarea\|setChatMessages\|\[SYS_PANEL\]" src/panel.js index.js` returns nothing.
- [ ] **Step 7: Commit** `feat: inject system prompt instead of writing into chat`.
