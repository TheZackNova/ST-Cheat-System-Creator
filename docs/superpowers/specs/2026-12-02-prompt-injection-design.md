# Prompt injection instead of chat insertion — design

Date: 2026-12-02 · Size: small change

## Intent

The panel currently writes a `[SYS_PANEL]` block into the last chat message and pre-fills the
input box for every action. The user wants the ST-Farm approach instead: the system's data is
injected as a fixed extension prompt, only while the current character is linked, and actions
(starting tasks, using system functions, etc.) add a short reminder telling the AI to show them
in the narrative.

## Goals

- "Liên kết thẻ nhân vật" toggle, stored per character (key by `name2`, like ST-Farm's `cs_<name>`).
- While linked, a fixed prompt via `setExtensionPrompt(id, text, IN_CHAT=1, depth=4)`:

  ```
  [Hệ thống - <system name>]
  Ký chủ: <name1> · Điểm: <points>
  Chức năng: <system.purpose>
  Giới thiệu: <system.summary>
  Ứng dụng:
  - <icon> <name>: <desc>
  Kho đồ:
  - <name> ×<count> (<category>, <rarity>): <desc>
  Nhiệm vụ đang làm:
  - <name> — Mục tiêu: <goal> — Thưởng: <reward>
  ```

- Reminders appended under `[Lời nhắc cho AI]` when the player:
  starts one or more tasks, completes a task, buys, uses an item, draws, decomposes,
  uses an exclusive function ("Ứng dụng"). Each says what happened and that it must be
  reflected in the narrative.
- Reminder lifetime: survives the next AI reply including swipes/regenerations; removed when
  the user sends the following message.
- Unlinked or no chat open: prompt cleared.

## Non-goals

- Per-character system data (user chose: keep one shared system).
- Rebuilding from the Tavern Helper script.

## Anti-goals

- No writes into chat messages and no auto-filled input box.
- No exclusive-function HTML in the prompt (token cost).

## Approaches

1. Keep `src/panel.js` generated, add ~10 more exact-match transforms — fragile. Rejected.
2. **Chosen:** `src/panel.js` becomes hand-maintained source. New `src/prompt.js` owns
   prompt text, reminders, `setExtensionPrompt`, link state and chat events. `panel.js` calls
   it from `insertIntoChat` (renamed role: report action) and `saveState`.

## Decided

- Shared system state; link flag per character in `extension_settings.nailong_system_panel_links`.
- Link toggle in the panel top bar and in the extension settings drawer.
- Injection position IN_CHAT depth 4 (same as ST-Farm).

## Left to the builder

- Exact Vietnamese wording of reminders; inventory grouping/count when duplicate names.
- Pending reminders are kept in memory and in extension settings so a reload does not lose them.
- `scripts/build-from-script.mjs` is removed and the README updated.
