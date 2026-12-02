import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, addReminder, onUserMessageSent, readSharedState } from '../src/prompt.js';

const sample = () => ({
    initialized: true,
    system: { name: 'Siêu Cấp Sinh Tồn', purpose: 'P', summary: 'S' },
    points: 1500,
    exclusiveFunctions: [{ icon: '🧭', name: 'Siêu Sinh Tồn', desc: 'Dò tìm', html: '<div>x</div>' }],
    inventory: [
        { name: 'Hạt', category: 'Tiêu hao', rarity: 'Thường', desc: 'Chữa' },
        { name: 'Hạt', category: 'Tiêu hao', rarity: 'Thường', desc: 'Chữa' },
    ],
    tasks: [
        { name: 'T1', goal: 'G', reward: 50, status: 'doing' },
        { name: 'T2', status: 'todo' },
    ],
});

test('header and points', () => {
    const p = buildSystemPrompt(sample(), 'An', []);
    assert.ok(p.startsWith('[Hệ thống - Siêu Cấp Sinh Tồn]'));
    assert.ok(p.includes('Ký chủ: An · Điểm: 1500'));
    assert.ok(p.includes('- 🧭 Siêu Sinh Tồn: Dò tìm'));
    assert.ok(p.includes('- Hạt ×2 (Tiêu hao, Thường): Chữa'));
    assert.ok(p.includes('- T1 — Mục tiêu: G — Thưởng: 50 điểm'));
    assert.ok(!p.includes('T2'));
    assert.ok(!p.includes('<div>'));
});

test('uninitialized state -> empty prompt', () => {
    assert.equal(buildSystemPrompt({ ...sample(), initialized: false }, 'An', []), '');
});

test('reminders section', () => {
    const withR = buildSystemPrompt(sample(), 'An', addReminder([], 'buy', 'X'));
    assert.ok(withR.includes('[Lời nhắc cho AI]'));
    assert.ok(withR.includes('- X'));
    assert.ok(!buildSystemPrompt(sample(), 'An', []).includes('[Lời nhắc cho AI]'));
});

test('multiple task starts accumulate', () => {
    let r = addReminder([], 'task-start', 'nhận A');
    r = addReminder(r, 'task-start', 'nhận B');
    const p = buildSystemPrompt(sample(), 'An', r);
    assert.ok(p.includes('- nhận A') && p.includes('- nhận B'));
});

test('lifecycle', () => {
    let r = addReminder([], 'use', 'U');
    r = onUserMessageSent(r);
    assert.equal(r.length, 1);
    r = addReminder(r, 'draw', 'D');
    r = onUserMessageSent(r);
    assert.deepEqual(r.map((x) => x.text), ['D']);
    assert.equal(r[0].sentAt, 1);
    r = onUserMessageSent(r);
    assert.equal(r.length, 0);
});

test('queue round-trips through JSON', () => {
    const r = addReminder([], 'excl', 'E');
    assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

/* ---------- Bridge ---------- */
import { createPromptBridge } from '../src/prompt.js';

function fakeCtx(name2 = 'A') {
    const handlers = {};
    const c = {
        name1: 'An',
        name2,
        groupId: null,
        characterId: 0,
        chatId: 'chat-' + name2,
        chat: [{ mes: 'hi' }],
        extensionSettings: {},
        injected: [],
        saveSettingsDebounced() {},
        setExtensionPrompt(id, text, pos, depth) { c.injected.push({ id, text, pos, depth }); },
        event_types: { CHAT_CHANGED: 'chat_changed', MESSAGE_SENT: 'message_sent' },
        eventSource: {
            on(e, f) { (handlers[e] ||= []).push(f); },
            removeListener(e, f) { handlers[e] = (handlers[e] || []).filter((x) => x !== f); },
        },
        fire(e) { (handlers[e] || []).forEach((f) => f()); },
        last() { return c.injected[c.injected.length - 1]; },
    };
    return c;
}

test('bridge follows link per character', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.setLinked(true);
    assert.ok(c.last().text.startsWith('[Hệ thống - '));
    assert.deepEqual([c.last().id, c.last().pos, c.last().depth], ['nailong_system_panel', 1, 4]);
    c.name2 = 'B';
    c.fire('chat_changed');
    assert.equal(c.last().text, '');
    assert.equal(b.isLinked(), false);
    c.name2 = 'A';
    c.fire('chat_changed');
    assert.ok(c.last().text.length > 0);
});

test('no character key -> empty prompt', () => {
    const c = fakeCtx('');
    const b = createPromptBridge(() => c, sample);
    assert.equal(b.canLink(), false);
    b.setLinked(true);
    assert.equal(b.isLinked(), false);
    b.refresh();
    assert.equal(c.last().text, '');
    const g = fakeCtx('A');
    g.groupId = 'g1';
    assert.equal(createPromptBridge(() => g, sample).canLink(), false);
});

test('report then two MESSAGE_SENT clears reminder', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.setLinked(true);
    b.report('task-start', 'Người chơi vừa nhận nhiệm vụ「T1」');
    assert.ok(c.last().text.includes('[Lời nhắc cho AI]'));
    c.fire('message_sent');
    assert.ok(c.last().text.includes('「T1」'));
    c.fire('message_sent');
    assert.ok(!c.last().text.includes('[Lời nhắc cho AI]'));
});

test('report while unlinked stores nothing', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.report('buy', 'X');
    b.setLinked(true);
    assert.ok(!c.last().text.includes('[Lời nhắc cho AI]'));
});

test('reminders persist in extension settings', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.setLinked(true);
    b.report('use', 'U');
    b.dispose();
    const b2 = createPromptBridge(() => c, sample);
    b2.refresh();
    assert.ok(c.last().text.includes('- U'));
});

/* ---------- Final review fixes ---------- */

test('pseudo character (no characterId) cannot link', () => {
    const c = fakeCtx('SillyTavern System');
    c.characterId = undefined;
    const b = createPromptBridge(() => c, sample);
    assert.equal(b.canLink(), false);
    b.setLinked(true);
    assert.equal(b.isLinked(), false);
});

test('MESSAGE_SENT in another chat keeps pending reminders', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.setLinked(true);
    b.report('task-start', 'nhận T1');
    c.name2 = 'B'; c.chatId = 'chat-B';
    c.fire('chat_changed');
    c.fire('message_sent');
    c.fire('message_sent');
    c.name2 = 'A'; c.chatId = 'chat-A';
    c.fire('chat_changed');
    assert.ok(c.last().text.includes('nhận T1'));
});

test('reminders only shown in the chat they were made in', () => {
    const c = fakeCtx('A');
    const b = createPromptBridge(() => c, sample);
    b.setLinked(true);
    b.report('buy', 'mua X');
    c.name2 = 'B'; c.chatId = 'chat-B';
    b.setLinked(true);
    assert.ok(!c.last().text.includes('mua X'));
});

test('inventory capped at 30 with remainder note and short descriptions', () => {
    const s = sample();
    s.inventory = Array.from({ length: 35 }, (_, i) => ({ name: 'Đồ ' + i, desc: 'x'.repeat(400) }));
    const p = buildSystemPrompt(s, 'An', []);
    assert.ok(p.includes('- Đồ 29'));
    assert.ok(!p.includes('- Đồ 30 '));
    assert.ok(p.includes('…và 5 món khác'));
    assert.ok(!p.includes('x'.repeat(200)));
});

test('readSharedState falls back to localStorage copy', () => {
    const saved = { schema: 3, initialized: true, points: 7 };
    const storage = { getItem: (k) => (k === 'nlsp_full_state' ? JSON.stringify(saved) : null) };
    assert.equal(readSharedState({}, storage).points, 7);
    assert.equal(readSharedState({ nailong_system_panel: { points: 9 } }, storage).points, 9);
    assert.deepEqual(readSharedState({}, { getItem: () => null }), {});
    assert.deepEqual(readSharedState({}, { getItem: () => '{bad' }), {});
});
