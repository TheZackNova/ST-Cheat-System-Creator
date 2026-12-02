import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, addReminder, onUserMessageSent } from '../src/prompt.js';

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
