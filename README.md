# ST Cheat System Creator

SillyTavern UI extension that runs the **Bảng Hệ Thống** ("Tạo hệ thống tuỳ thân") panel — a personal "system" with tasks, shop, gacha draws, inventory and chat, driven by your own OpenAI-compatible API.

It is a conversion of the Tavern Helper (JS-Slash-Runner) script of the same name. The panel UI and logic are unchanged; only the host glue was replaced.

## Install

SillyTavern → Extensions → **Install extension** → paste:

```
https://github.com/TheZackNova/ST-Cheat-System-Creator
```

Then open the panel from:

- the wand menu (🪄) → **Bảng Hệ Thống**, or
- Extensions settings → **Bảng Hệ Thống (Cheat System)** → *Mở bảng*, or
- the slash command `/hethong`.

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

## Rebuild from a newer script export

```
node scripts/build-from-script.mjs "path/to/tavern_helper_script-....json"
```

Only the script's `content` is read; the export's `data` block (which may contain your API key) is never copied. Exports matching `tavern_helper_script-*.json` are git-ignored.
