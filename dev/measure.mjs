/**
 * Horae-Lite dev harness — measures the real injected prompt size for old chats.
 * Usage: node dev/measure.mjs [chatFile ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DATA = path.resolve(EXT, '../..');

globalThis.window = globalThis;
globalThis.document = {
    documentElement: { lang: 'zh-CN' },
    querySelector: () => null,
    addEventListener: () => {},
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }),
};
Object.defineProperty(globalThis, 'navigator', {
    value: { languages: ['zh-CN'], language: 'zh-CN' },
    configurable: true,
});
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.fetch = async () => { throw new Error('fetch stub'); };

const { horaeManager } = await import(pathToFileURL(path.join(EXT, 'core/horaeManager.js')).href);

const settings = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf-8')).extension_settings.horae;
settings.liteInject = { enabled: true, rulesProfile: 'lite', ...(settings.liteInject || {}) };
settings.liteCleanup = { enabled: true, junkFilter: true, ...(settings.liteCleanup || {}) };

const HEADER_LABELS = [
    '当前状态快照', '时间', '时间参考', '场景', '场景记忆', '在场', '情绪', '关系网络',
    '物品清单', '好感', '已知NPC', '待办事项', '剧情轨迹', 'Known NPCs', 'Item List',
    'Story Timeline', 'Agenda', 'Scene', 'Time',
];

function loadChat(file) {
    const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/).filter(Boolean);
    const chat = [];
    for (let i = 1; i < lines.length; i++) {
        try { chat.push(JSON.parse(lines[i])); } catch { /* ignore */ }
    }
    return chat;
}

function sections(text) {
    const out = new Map();
    let cur = '(head)';
    const push = (label, line) => {
        if (!out.has(label)) out.set(label, []);
        out.get(label).push(line);
    };
    for (const line of text.split('\n')) {
        const m = line.match(/^\[([^\]|:：]+)(?:[|:：\]]|$)/);
        if (m && (HEADER_LABELS.includes(m[1].trim()) || /^\p{Script=Han}{2,10}$/u.test(m[1].trim()))) {
            cur = m[1].trim();
        }
        push(cur, line);
    }
    const res = {};
    for (const [k, arr] of out) res[k] = arr.join('\n').length;
    return res;
}

const files = process.argv.slice(2).length
    ? process.argv.slice(2)
    : [
        path.join(DATA, 'chats/木叶创立四人桶/木叶创立四人桶 - 大名杀传说.jsonl'),
        path.join(DATA, 'chats/只剩蛇院的霍格沃茨/只剩蛇院的霍格沃茨 - 2026-06-02@01h31m52s.jsonl'),
    ];

horaeManager.settings = settings;
horaeManager.context = { name1: '凛音', name2: '测试角色' };

for (const file of files) {
    if (!fs.existsSync(file)) { console.log('missing', file); continue; }
    const chat = loadChat(file);
    horaeManager.getChat = () => chat;

    const t0 = performance.now();
    const state = horaeManager.getLatestState(0);
    const tState = performance.now() - t0;

    const t1 = performance.now();
    const prompt = horaeManager.generateCompactPrompt(0);
    const tPrompt = performance.now() - t1;

    const rules = horaeManager.generateSystemPromptAddition();

    console.log('='.repeat(60));
    console.log(path.basename(file));
    console.log(`  chat.length=${chat.length}`);
    console.log(`  getLatestState: ${tState.toFixed(1)}ms   generateCompactPrompt: ${tPrompt.toFixed(1)}ms`);
    console.log(`  state items=${Object.keys(state.items || {}).length} npcs=${Object.keys(state.npcs || {}).length} costumes=${Object.keys(state.costumes || {}).length}`);
    console.log(`  data prompt: ${prompt.length} chars / ${prompt.split('\n').length} lines`);
    console.log(`  rules prompt: ${rules.length} chars`);
    console.log(`  TOTAL: ${prompt.length + rules.length} chars  (~${Math.round((prompt.length + rules.length) / 1.5)} tok est)`);
    const s = sections(prompt);
    const order = Object.entries(s).sort((a, b) => b[1] - a[1]);
    for (const [k, v] of order) console.log(`    - ${k}: ${v}`);

    // Lite 清理（黑名单机制）后的效果
    const beforeItems = Object.keys(horaeManager.getLatestState(0).items || {}).length;
    const prune = horaeManager.pruneItems({ staleTurns: 30, keepImportant: true });
    const after = horaeManager.generateCompactPrompt(0);
    const afterItems = Object.keys(horaeManager.getLatestState(0).items || {}).length;
    console.log(`  [cleanup] purged ${prune.purged.length} stale items (${beforeItems} -> ${afterItems} remaining)`);
    console.log(`  [cleanup] prompt ${prompt.length} -> ${after.length} chars`);
}
