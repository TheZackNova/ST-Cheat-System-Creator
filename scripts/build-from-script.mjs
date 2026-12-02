#!/usr/bin/env node
/**
 * Regenerates src/panel.js from a Tavern Helper (JS-Slash-Runner) script export.
 *
 * Usage:
 *   node scripts/build-from-script.mjs "<path to tavern_helper_script-*.json>"
 *
 * Only the `content` field is read. The export's `data` field (which can hold an
 * API URL and key) is never copied into the repository.
 *
 * Every transform is an exact match that must apply exactly once; if the source
 * script changes shape, the build fails instead of producing a half-patched file.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const input = process.argv[2];
if (!input) {
    console.error('Usage: node scripts/build-from-script.mjs <tavern_helper_script.json>');
    process.exit(2);
}

const json = JSON.parse(readFileSync(input, 'utf8'));
if (json.type !== 'script' || typeof json.content !== 'string') {
    console.error('Input is not a Tavern Helper script export (expected type "script" with string content).');
    process.exit(1);
}
let src = json.content.replace(/\r\n/g, '\n');

function replaceOnce(label, find, replacement) {
    const isRegex = find instanceof RegExp;
    const count = isRegex
        ? (src.match(new RegExp(find.source, find.flags.includes('g') ? find.flags : find.flags + 'g')) || []).length
        : src.split(find).length - 1;
    if (count !== 1) {
        console.error(`Transform "${label}" expected 1 match, found ${count}.`);
        process.exit(1);
    }
    src = src.replace(find, replacement);
}

// 1. IIFE + TavernHelper guard  ->  exported factory that receives the adapter.
replaceOnce(
    'header',
    /^\(function \(\) \{\n    'use strict';\n\n    const TH = window\.TavernHelper;\n    if \(!TH \|\| typeof TH\.getVariables !== 'function'\) \{\n[^\n]*\n        return;\n    \}\n/,
    "export function startPanel(TH, host) {\n    'use strict';\n",
);

// 2. Script-scoped variables need a JS-Slash-Runner script_id; the extension stores
//    state in extension_settings instead (see index.js host.readStored/writeStored).
replaceOnce(
    'script id block',
    /    \/\* Lấy script_id của JS-Slash-Runner[^\n]*\n    let SCRIPT_ID = '';\n[\s\S]*?\n    function scriptVarOpts\(\) \{\n[^\n]*\n    \}\n/,
    "    /* Extension: trạng thái lưu trong extension_settings, không cần script_id */\n    function scriptVarOpts() { return {}; }\n",
);

// 3. Prefer extension_settings (synced by the server) over the browser-only copy.
replaceOnce(
    'load full state',
    'const fullRaw = ls.getItem(LS_FULL_KEY);',
    'const fullRaw = host.readStoredRaw() || ls.getItem(LS_FULL_KEY);',
);
replaceOnce(
    'read vars',
    'const vars = opts ? TH.getVariables(opts) : null;',
    'const vars = opts ? { [NS]: host.readStored() } : null;',
);
replaceOnce(
    'write vars',
    'if (opts) TH.insertOrAssignVariables({ [NS]: state }, opts);',
    'if (opts) host.writeStored(state);',
);

// 4. Script button listener -> entry points are registered by index.js.
replaceOnce(
    'script button',
    /    \/\* Lắng nghe nút script JS-Slash-Runner \*\/\n[\s\S]*?\n(    \/\* ---------- Khởi động ---------- \*\/)/,
    '    /* Extension: nút mở bảng do index.js đăng ký (menu đũa phép + bảng cài đặt) */\n\n$1',
);

// 5. Fix: "Tải Mô Hình" used to set connected=true and call render(), which jumps
//    to the main menu when the system is already initialized (editing the API from
//    ⚙ → "Quay Lại Cài Đặt API"). Stay on the API page, show the fetched model list,
//    and let "Tiếp Theo" move on; when editing, "Tiếp Theo" returns to the setup page.
replaceOnce(
    'pull models stays on API page',
    `                setStatus(\`Đã lấy \${models.length} mô hình, chuyển bước tiếp theo…\`, 'ok');
                state.connected = true;
                saveApiToLS(); saveState();
                render();`,
    `                const mtElPull = getDoc().getElementById('nlsp-api-maxtokens');
                if (mtElPull) state.api.maxTokens = Math.max(100, Number(mtElPull.value) || 30000);
                saveApiToLS(); saveState();
                renderApi();
                const stEl = getDoc().getElementById('nlsp-api-status');
                if (stEl) { stEl.textContent = \`Đã lấy \${models.length} mô hình. Chọn mô hình rồi bấm "Tiếp Theo".\`; stEl.style.color = '#9dffb0'; }`,
);
replaceOnce(
    'next button returns to setup when editing',
    `            state.connected = true;
            saveApiToLS(); saveState();
            render();
        });
    }`,
    `            state.connected = true;
            saveApiToLS(); saveState();
            if (state._editingSetup) renderInit(); else render();
        });
    }`,
);

// 6. Fix: selecting text in an input and releasing the mouse over the backdrop fires a
//    click whose target is the overlay, which closed the panel. Only close when the
//    press also started on the backdrop.
replaceOnce(
    'backdrop close needs press on backdrop',
    "overlay.addEventListener('click', (ev) => { if (ev.target === overlay) overlay.remove(); });",
    "let downOnBackdrop = false;\n" +
        "        overlay.addEventListener('pointerdown', (ev) => { downOnBackdrop = ev.target === overlay; });\n" +
        "        overlay.addEventListener('click', (ev) => { if (ev.target === overlay && downOnBackdrop) overlay.remove(); downOnBackdrop = false; });",
);

// 7. Close the factory and hand the controller back.
replaceOnce('footer', /\n\}\)\(\);\s*$/, '\n    return window.NailongSystemPanel;\n}\n');

// Safety: nothing from the Tavern Helper iframe runtime may remain.
for (const leftover of ['getButtonEvent', 'getScriptId', 'eventOn(', 'window.TavernHelper']) {
    if (src.includes(leftover)) {
        console.error(`Leftover Tavern Helper symbol after transform: ${leftover}`);
        process.exit(1);
    }
}

const banner =
    '/* Auto-generated by scripts/build-from-script.mjs from the Tavern Helper script\n' +
    ` * "${json.name}" (${json.id}). Edit the source script and rebuild, or edit here\n` +
    ' * and stop regenerating. */\n';

const out = resolve(root, 'src/panel.js');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, banner + src, 'utf8');
console.log(`Wrote ${out} (${src.length} chars)`);
