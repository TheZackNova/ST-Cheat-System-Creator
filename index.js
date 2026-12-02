/**
 * ST Cheat System Creator — SillyTavern UI extension entry.
 *
 * Wraps the "Tạo hệ thống tuỳ thân" panel (originally a Tavern Helper script) so it
 * runs as a normal extension in the main SillyTavern window. Tavern Helper is
 * optional: when it is installed its functions are used, otherwise the adapter
 * falls back to SillyTavern.getContext() and the DOM.
 */
import { startPanel } from './src/panel.js';

const MODULE = 'nailong_system_panel';
const LOG = '[Hệ Thống]';
const MENU_ID = 'nlsp-ext-menu-item';
const SETTINGS_ID = 'nlsp-ext-settings';

function ctx() {
    return SillyTavern.getContext();
}

function th(name) {
    const helper = globalThis.TavernHelper;
    return helper && typeof helper[name] === 'function' ? helper[name].bind(helper) : null;
}

/* ---------- Persistence (extension_settings, synced server-side) ---------- */
const host = {
    readStored() {
        const stored = ctx().extensionSettings[MODULE];
        return stored && typeof stored === 'object' ? stored : null;
    },
    readStoredRaw() {
        const stored = host.readStored();
        return stored && typeof stored.schema === 'number' ? JSON.stringify(stored) : null;
    },
    writeStored(state) {
        const c = ctx();
        c.extensionSettings[MODULE] = JSON.parse(JSON.stringify(state));
        c.saveSettingsDebounced();
    },
};

/* ---------- Tavern Helper compatible adapter ---------- */
function lastMessageId() {
    const chat = ctx().chat;
    return Array.isArray(chat) && chat.length ? chat.length - 1 : -1;
}

function rerenderMessage(id, message) {
    const c = ctx();
    if (typeof c.updateMessageBlock === 'function') {
        c.updateMessageBlock(id, message);
        return;
    }
    const el = document.querySelector(`#chat .mes[mesid="${id}"] .mes_text`);
    if (el && typeof c.messageFormatting === 'function') {
        el.innerHTML = c.messageFormatting(message.mes, message.name, message.is_system, message.is_user, id);
    }
}

async function loadWorldInfoNative(name) {
    const c = ctx();
    if (typeof c.loadWorldInfo === 'function') return c.loadWorldInfo(name);
    const res = await fetch('/api/worldinfo/get', {
        method: 'POST',
        headers: c.getRequestHeaders(),
        body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} khi đọc sách thế giới "${name}"`);
    return res.json();
}

const TH = {
    getLastMessageId() {
        const f = th('getLastMessageId');
        return f ? f() : lastMessageId();
    },
    getChatMessages(id) {
        const f = th('getChatMessages');
        if (f) return f(id);
        const m = ctx().chat[id];
        return m ? [{ message_id: id, message: String(m.mes ?? ''), name: m.name, is_user: !!m.is_user }] : [];
    },
    async setChatMessages(list, options) {
        const f = th('setChatMessages');
        if (f) return f(list, options);
        const c = ctx();
        for (const item of list) {
            const m = c.chat[item.message_id];
            if (!m) continue;
            m.mes = item.message;
            rerenderMessage(item.message_id, m);
        }
        if (typeof c.saveChat === 'function') await c.saveChat();
        else if (typeof c.saveChatConditional === 'function') await c.saveChatConditional();
    },
    getWorldbookNames() {
        const f = th('getWorldbookNames');
        if (f) return f();
        const select = document.querySelector('#world_editor_select') || document.querySelector('#world_info');
        if (!select) return [];
        return Array.from(select.options)
            .map((o) => o.textContent.trim())
            .filter((n) => n && !/^---/.test(n));
    },
    async getWorldbook(name) {
        const f = th('getWorldbook');
        if (f) return f(name);
        const data = await loadWorldInfoNative(name);
        const entries = data && data.entries ? Object.values(data.entries) : [];
        return entries.map((e) => ({ name: e.comment || '', comment: e.comment || '', content: e.content || '', uid: e.uid }));
    },
};
// Only exposed when Tavern Helper provides it; the panel checks typeof before calling.
if (th('getScriptTrees')) TH.getScriptTrees = (opts) => th('getScriptTrees')(opts);

/* ---------- Entry points ---------- */
let panel = null;

function toggle() {
    if (!panel) {
        toastr.error('Bảng Hệ Thống chưa khởi động được, xem console (F12).', 'Bảng Hệ Thống');
        return;
    }
    panel.toggle();
}

function addMenuItem() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById(MENU_ID)) return;
    const item = document.createElement('div');
    item.id = MENU_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML = '<div class="fa-solid fa-wand-magic-sparkles extensionsMenuExtensionButton"></div><span>Bảng Hệ Thống</span>';
    item.addEventListener('click', toggle);
    menu.appendChild(item);
}

function addSettingsDrawer() {
    const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!container || document.getElementById(SETTINGS_ID)) return;
    const wrap = document.createElement('div');
    wrap.id = SETTINGS_ID;
    wrap.innerHTML = `
        <div class="inline-drawer">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>Bảng Hệ Thống (Cheat System)</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <p>Mở bảng từ menu đũa phép (<i class="fa-solid fa-wand-magic-sparkles"></i>) hoặc nút bên dưới.</p>
                <div class="flex-container">
                    <div class="menu_button" data-nlsp="open">Mở bảng</div>
                </div>
                <small>Tavern Helper: <span data-nlsp="th"></span></small>
            </div>
        </div>`;
    wrap.querySelector('[data-nlsp="open"]').addEventListener('click', toggle);
    wrap.querySelector('[data-nlsp="th"]').textContent = globalThis.TavernHelper
        ? 'có — dùng hàm Tavern Helper khi có'
        : 'không — dùng API gốc SillyTavern (danh sách script thẻ sẽ trống)';
    container.appendChild(wrap);
}

function registerSlashCommand() {
    const c = ctx();
    if (!c.SlashCommandParser || !c.SlashCommand) return;
    c.SlashCommandParser.addCommandObject(
        c.SlashCommand.fromProps({
            name: 'hethong',
            callback: () => {
                toggle();
                return '';
            },
            helpString: 'Mở/đóng Bảng Hệ Thống (ST Cheat System Creator).',
        }),
    );
}

function init() {
    if (globalThis.NailongSystemPanel) {
        console.warn(LOG, 'Đã có NailongSystemPanel (script Tavern Helper cũ còn bật?). Hãy tắt script cũ để tránh chạy 2 bảng.');
    }
    try {
        panel = startPanel(TH, host);
    } catch (e) {
        console.error(LOG, 'Khởi động bảng thất bại:', e);
    }
    try { addMenuItem(); } catch (e) { console.warn(LOG, 'Không thêm được mục menu:', e); }
    try { addSettingsDrawer(); } catch (e) { console.warn(LOG, 'Không thêm được bảng cài đặt:', e); }
    try { registerSlashCommand(); } catch (e) { console.warn(LOG, 'Không đăng ký được /hethong:', e); }
}

const { eventSource, event_types } = ctx();
if (document.getElementById('extensionsMenu')) init();
else eventSource.once(event_types.APP_READY, init);
