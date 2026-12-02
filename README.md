# ST Cheat System Creator

SillyTavern UI extension that runs the **Bảng Hệ Thống** ("Tạo hệ thống tuỳ thân") panel — a personal "system" with tasks, shop, gacha draws, inventory and chat, driven by your own OpenAI-compatible API.

It is a conversion of the Tavern Helper (JS-Slash-Runner) script of the same name. The panel UI and logic come from that script; chat insertion was replaced by prompt injection.

## Install

SillyTavern → Extensions → **Install extension** → paste:

```
https://github.com/TheZackNova/ST-Cheat-System-Creator
```

Then open the panel from:

- the wand menu (🪄) → **Bảng Hệ Thống**, or
- Extensions settings → **Bảng Hệ Thống (Cheat System)** → *Mở bảng*, or
- the slash command `/hethong`.
- the floating 🔮 button (drag to move; position is remembered per browser; a green dot means the current character is linked). Hide it in Extensions settings → *Hiện nút nổi*.

**If you still have the old Tavern Helper script enabled, disable it**, otherwise two panels share the same overlay id.

## What changed versus the script

| Script (Tavern Helper) | Extension |
| --- | --- |
| Script button "Bảng Hệ Thống" | Wand-menu item, settings drawer button, `/hethong` |
| Script variables (`type: 'script'`) | `extension_settings.nailong_system_panel` (saved on the server) |
| Requires Tavern Helper | Tavern Helper optional; falls back to `SillyTavern.getContext()` |

Browser `localStorage` keys `nlsp_full_state` / `nlsp_api_config` are still read and written, so settings from the script carry over on the same browser.

Without Tavern Helper, the "card scripts" context list is empty (that feature reads Tavern Helper script trees). Chat insertion and worldbook reading use SillyTavern's own API.

## Privacy

Your API URL and key are stored in SillyTavern's `settings.json` (extension settings) and in browser `localStorage`. Requests go directly from your browser to the API URL you configure.

## Prompt injection

The panel no longer writes into chat messages. Instead, while the current character is **linked**, the system's data is injected into the prompt (in-chat, depth 4):

```
[Hệ thống - <tên hệ thống>]
Ký chủ: <tên user> · Điểm: <điểm>
Chức năng / Giới thiệu
Ứng dụng: chức năng riêng (tên + mô tả)
Kho đồ: vật phẩm ×số lượng
Nhiệm vụ đang làm
```

- **Link toggle:** 🔗 icon in the panel's top bar, or the checkbox in the extension settings. Stored per character; group chats cannot be linked.
- **Reminders:** starting/completing tasks, buying, using items, drawing, decomposing and using a system function add a line under `[Lời nhắc cho AI]` asking the AI to show it in the narrative. A reminder stays through the next AI reply (including swipes/regenerations) and is removed when you send the following message.
- The system data itself is shared by all characters; only the link is per character.

## Development

```
npm test
```

Runs the prompt-builder and bridge tests (`node --test`). `src/panel.js` is hand-maintained; the original Tavern Helper export is no longer used to regenerate it.
