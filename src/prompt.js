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

function inventoryLine({ item, count }) {
    const tags = [item.category, item.rarity].filter(Boolean).join(', ');
    const desc = clean(item.desc);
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
    return `- ${f.icon ? f.icon + ' ' : ''}${clean(f.name)}${desc ? `: ${desc}` : ''}`;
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
    lines.push('Kho đồ:', ...(inv.length ? inv.map(inventoryLine) : ['- (trống)']));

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

export function addReminder(list, kind, text) {
    return [...(Array.isArray(list) ? list : []), { kind, text: String(text ?? ''), sentAt: null }];
}

/** First user send arms a reminder (it rides that AI turn); the next send drops it. */
export function onUserMessageSent(list) {
    return (Array.isArray(list) ? list : [])
        .filter((r) => r.sentAt === null)
        .map((r) => ({ ...r, sentAt: 1 }));
}
