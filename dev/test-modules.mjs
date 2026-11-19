/**
 * Horae-Lite dev test — canon divergence & stats.
 * Usage: node dev/test-modules.mjs
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

globalThis.window = globalThis;
globalThis.document = { documentElement: { lang: 'zh-CN' }, querySelector: () => null };
Object.defineProperty(globalThis, 'navigator', { value: { languages: ['zh-CN'], language: 'zh-CN' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.fetch = async () => { throw new Error('stub'); };

const { horaeManager, createEmptyMeta } = await import(pathToFileURL(path.join(EXT, 'core/horaeManager.js')).href);

const settings = { canonEnabled: true, statsEnabled: true, customSystemPrompt: '', aiOutputLanguage: 'zh-CN' };
horaeManager.settings = settings;
horaeManager.context = { name1: '凛音', name2: '角色' };

function makeChat() {
    const chat = [ { is_user: false, mes: '', horae_meta: createEmptyMeta() } ];
    chat[0].horae_meta.stats = {
        defs: [
            { key: '积分', label: '积分', initial: 100 },
            { key: '能量', label: '能量', initial: 50, max: 100 },
        ],
        values: { '积分': 100, '能量': 50 },
        log: [],
    };
    return chat;
}

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('解析 canon 行', () => {
    const r = horaeManager.parseHoraeTag('<horae>\ncanon:人物|原作中已死=本作中存活\n</horae>');
    return r?.canonEntries?.length === 1
        && r.canonEntries[0].category === '人物'
        && r.canonEntries[0].canon === '原作中已死'
        && r.canonEntries[0].here === '本作中存活';
});

test('解析 stat 增量/绝对值/上限', () => {
    const r = horaeManager.parseHoraeTag('<horae>\nstat:积分=+50\nstat:能量=120\nstat:能量=80/90\n</horae>');
    const c = r.statChanges;
    return c.length === 3
        && c[0].op === 'delta' && c[0].value === 50
        && c[1].op === 'absolute' && c[1].value === 120
        && c[2].max === 90 && c[2].value === 80;
});

test('stat 写入只作用于已定义键 + clamp', () => {
    const chat = makeChat();
    horaeManager.getChat = () => chat;
    const applied = horaeManager._applyStatChanges([
        { key: '积分', op: 'delta', value: 50 },
        { key: '能量', op: 'absolute', value: 999 },
        { key: '不存在的键', op: 'delta', value: 10 },
    ], 1);
    const stats = chat[0].horae_meta.stats;
    return applied === 2 && stats.values['积分'] === 150 && stats.values['能量'] === 100
        && stats.values['不存在的键'] === undefined;
});

test('canon 去重（同分类同原作只更新本作）', () => {
    const chat = makeChat();
    horaeManager.getChat = () => chat;
    horaeManager._mergeCanonDiff([{ category: '人物', canon: '原作中已死', here: '本作中存活' }]);
    horaeManager._mergeCanonDiff([{ category: '人物', canon: '原作中已死', here: '本作中重伤' }]);
    const entries = chat[0].horae_meta.canonDiff.entries;
    return entries.length === 1 && entries[0].here === '本作中重伤';
});

test('canon- 失效', () => {
    const chat = makeChat();
    horaeManager.getChat = () => chat;
    horaeManager._mergeCanonDiff([{ category: '人物', canon: '原作中已死', here: '本作中存活' }]);
    const removed = horaeManager._removeCanonDiff(['已死']);
    return removed === 1 && chat[0].horae_meta.canonDiff.entries.length === 0;
});

test('注入包含同人差分与数值，且不含好感度', () => {
    const chat = makeChat();
    chat[0].horae_meta.canonDiff = { work: '', entries: [{ id: 'x', category: '人物', canon: '原作中已死', here: '本作中存活', enabled: true }] };
    chat[0].horae_meta.scene = { location: '酒馆', characters_present: ['凛音'], atmosphere: '' };
    horaeManager.getChat = () => chat;
    const prompt = horaeManager.generateCompactPrompt(0);
    return prompt.includes('同人差分') && prompt.includes('原作中已死')
        && prompt.includes('积分:100') && !prompt.includes('好感');
});

test('模块关闭时不注入', () => {
    const chat = makeChat();
    chat[0].horae_meta.canonDiff = { work: '', entries: [{ id: 'x', category: '人物', canon: 'a', here: 'b', enabled: true }] };
    horaeManager.getChat = () => chat;
    settings.canonEnabled = false;
    settings.statsEnabled = false;
    const prompt = horaeManager.generateCompactPrompt(0);
    settings.canonEnabled = true;
    settings.statsEnabled = true;
    return !prompt.includes('同人差分') && !prompt.includes('积分:100');
});

let pass = 0, fail = 0;
for (const [name, fn] of cases) {
    try {
        const ok = fn();
        if (ok) { pass++; console.log('ok   ', name); }
        else { fail++; console.log('FAIL ', name); }
    } catch (err) {
        fail++;
        console.log('ERR  ', name, '-', err.message);
    }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
