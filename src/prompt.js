/**
 * System prompt injection for the Bảng Hệ Thống panel.
 *
 * Pure part: builds the prompt text from the shared panel state and manages the
 * one-turn action reminders. The SillyTavern bridge lives further down.
 */

export const PROMPT_ID = 'nailong_system_panel';

/* ---------- Pure: prompt text ---------- */

function clean(text) {
    return String(text ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function groupInventory(items) {
    const groups = new Map();
    for (const it of Array.isArray(items) ? items : []) {
        if (!it || !it.name) continue;
        const key = [it.name, it.category || '', it.rarity || ''].join('\u0000');
        const g = groups.get(key);
        if (g) g.count += 1;
        else groups.set(key, { item: it, count: 1 });
    }
    return [...groups.values()];
}

const MAX_ITEMS = 30;
const MAX_DESC = 160;

function shorten(text) {
    const t = clean(text);
    return t.length > MAX_DESC ? t.slice(0, MAX_DESC - 1) + '…' : t;
}

function inventoryLine({ item, count }) {
    const tags = [item.category, item.rarity].filter(Boolean).join(', ');
    const desc = shorten(item.desc);
    return `- ${clean(item.name)} ×${count}${tags ? ` (${tags})` : ''}${desc ? `: ${desc}` : ''}`;
}

function taskLine(t) {
    let line = `- ${clean(t.name)}`;
    if (t.goal) line += ` — Mục tiêu: ${clean(t.goal)}`;
    const rewards = [];
    if (t.reward) rewards.push(`${t.reward} điểm`);
    if (t.itemReward) rewards.push(clean(t.itemReward));
    if (rewards.length) line += ` — Thưởng: ${rewards.join(' · ')}`;
    return line;
}

function appLine(f) {
    const desc = clean(f.desc);
    const lv = Number(f.level) > 1 ? ` (Cấp ${Number(f.level)})` : '';
    return `- ${f.icon ? f.icon + ' ' : ''}${clean(f.name)}${lv}${desc ? `: ${desc}` : ''}`;
}

/**
 * @param {object} state shared panel state
 * @param {string} userName persona name (ctx.name1)
 * @param {Array<{kind:string,text:string,sentAt:number|null}>} reminders
 * @returns {string} prompt text, or '' when the system is not initialized
 */
export function buildSystemPrompt(state, userName, reminders) {
    if (!state || !state.initialized) return '';
    const sys = state.system || {};
    const lines = [`[Hệ thống - ${clean(sys.name) || 'Bảng Hệ Thống'}]`];
    lines.push(`Ký chủ: ${clean(userName) || 'Người chơi'} · Điểm: ${Number(state.points) || 0}`);
    if (sys.purpose) lines.push(`Chức năng: ${clean(sys.purpose)}`);
    if (sys.summary) lines.push(`Giới thiệu: ${clean(sys.summary)}`);

    const apps = (state.exclusiveFunctions || []).filter((f) => f && f.name);
    if (apps.length) lines.push('Ứng dụng:', ...apps.map(appLine));

    const inv = groupInventory(state.inventory);
    lines.push('Kho đồ:', ...(inv.length ? inv.slice(0, MAX_ITEMS).map(inventoryLine) : ['- (trống)']));
    if (inv.length > MAX_ITEMS) lines.push(`- …và ${inv.length - MAX_ITEMS} món khác`);

    const doing = (state.tasks || []).filter((t) => t && t.status === 'doing');
    if (doing.length) lines.push('Nhiệm vụ đang làm:', ...doing.map(taskLine));

    lines.push('', 'Hướng dẫn cho AI: Đây là dữ liệu hệ thống của người chơi, chỉ dùng làm bối cảnh. Không tự thêm vật phẩm, điểm hay nhiệm vụ ngoài danh sách trên.');

    const list = Array.isArray(reminders) ? reminders : [];
    if (list.length) {
        lines.push('', '[Lời nhắc cho AI]', ...list.map((r) => `- ${r.text}`));
        lines.push('Hãy thể hiện các sự kiện trên một cách tự nhiên trong chính văn của lượt trả lời này.');
    }
    return lines.join('\n');
}

/* ---------- Pure: reminder lifecycle ---------- */

export function addReminder(list, kind, text, chatId) {
    const r = { kind, text: String(text ?? ''), sentAt: null };
    if (chatId !== undefined) r.chatId = chatId;
    return [...(Array.isArray(list) ? list : []), r];
}

/** First user send arms a reminder (it rides that AI turn); the next send drops it. */
export function onUserMessageSent(list) {
    return (Array.isArray(list) ? list : [])
        .filter((r) => r.sentAt === null)
        .map((r) => ({ ...r, sentAt: 1 }));
}

/* ---------- SillyTavern bridge ---------- */

const LINKS_KEY = 'nailong_system_panel_links';
const REMINDERS_KEY = 'nailong_system_panel_reminders';
const IN_CHAT = 1;
const DEPTH = 4;

/**
 * @param {() => object} getCtx returns SillyTavern.getContext()
 * @param {() => object} readState returns the current shared panel state
 */
export function createPromptBridge(getCtx, readState) {
    const listeners = [];
    const subscriptions = [];

    const settings = () => getCtx().extensionSettings;
    const charKey = () => {
        const c = getCtx();
        if (c.groupId || c.characterId === undefined || c.characterId === null) return '';
        return String(c.name2 || '').trim();
    };
    const allReminders = () => (Array.isArray(settings()[REMINDERS_KEY]) ? settings()[REMINDERS_KEY] : []);
    const chatId = () => String(getCtx().chatId ?? '');
    const isHere = (r) => (r.chatId ?? '') === chatId();
    const reminders = () => allReminders().filter(isHere);
    const setReminders = (list) => {
        settings()[REMINDERS_KEY] = list;
        getCtx().saveSettingsDebounced();
    };

    function canLink() {
        return charKey() !== '';
    }

    function isLinked() {
        const key = charKey();
        const links = settings()[LINKS_KEY];
        return !!(key && links && links[key]);
    }

    function refresh() {
        const c = getCtx();
        const text = isLinked() ? buildSystemPrompt(readState(), c.name1, reminders()) : '';
        if (typeof c.setExtensionPrompt === 'function') c.setExtensionPrompt(PROMPT_ID, text, IN_CHAT, DEPTH);
    }

    function notify() {
        for (const cb of listeners) {
            try { cb(isLinked()); } catch (e) { console.warn('[Hệ Thống] onChange lỗi:', e); }
        }
    }

    function setLinked(on) {
        const key = charKey();
        if (!key) return;
        const s = settings();
        s[LINKS_KEY] = { ...(s[LINKS_KEY] || {}), [key]: !!on };
        if (!on) delete s[LINKS_KEY][key];
        getCtx().saveSettingsDebounced();
        refresh();
        notify();
    }

    function report(kind, text) {
        if (!isLinked()) return;
        setReminders(addReminder(allReminders(), kind, text, chatId()));
        refresh();
    }

    function on(eventName, fn) {
        const c = getCtx();
        if (!eventName || !c.eventSource) return;
        c.eventSource.on(eventName, fn);
        subscriptions.push(() => c.eventSource.removeListener(eventName, fn));
    }

    const types = getCtx().event_types || {};
    on(types.CHAT_CHANGED, () => { refresh(); notify(); });
    on(types.MESSAGE_SENT, () => {
        if (isLinked() && reminders().length) {
            setReminders([...allReminders().filter((r) => !isHere(r)), ...onUserMessageSent(reminders())]);
        }
        refresh();
    });

    return {
        isLinked,
        setLinked,
        canLink,
        report,
        refresh,
        onChange(cb) { listeners.push(cb); },
        dispose() {
            subscriptions.splice(0).forEach((off) => off());
            listeners.length = 0;
        },
    };
}


/* ---------- Shared state for the bridge ---------- */

/** Saved copy from extension settings, else the browser copy the old script wrote. */
export function readSharedState(extensionSettings, storage) {
    const saved = extensionSettings && extensionSettings[PROMPT_ID];
    if (saved && typeof saved === 'object') return saved;
    try {
        const raw = storage && storage.getItem('nlsp_full_state');
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
        return {};
    }
}
