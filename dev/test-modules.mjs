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
const { applyInjectBudget, resolveLiteOptions } = await import(pathToFileURL(path.join(EXT, 'core/injectBudget.js')).href);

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

// ── 认知边界（防上帝视角） ──
test('解析 know 行（认知边界）', () => {
    const r = horaeManager.parseHoraeTag('<horae>\nknow:密道在书房=char\nknow:父亲还活着=user,小明\n</horae>');
    return r?.cognitionEntries?.length === 2
        && r.cognitionEntries[0].fact === '密道在书房'
        && r.cognitionEntries[0].unknown[0] === 'char'
        && r.cognitionEntries[1].unknown.length === 2;
});

test('解析 know- 失效', () => {
    const r = horaeManager.parseHoraeTag('<horae>\nknow-:密道\n</horae>');
    return r?.cognitionDeleted?.length === 1 && r.cognitionDeleted[0] === '密道';
});

test('认知合并：同事实覆盖名单，空名单删除', () => {
    const chat = makeChat();
    horaeManager.getChat = () => chat;
    horaeManager._mergeCognition([{ fact: '密道在书房', unknown: ['char'] }], 1);
    horaeManager._mergeCognition([{ fact: '密道在书房', unknown: ['char', 'user'] }], 2);
    let entries = chat[0].horae_meta.cognition.entries;
    const overwritten = entries.length === 1 && entries[0].unknown.length === 2;
    horaeManager._mergeCognition([{ fact: '密道在书房', unknown: [] }], 3);
    entries = chat[0].horae_meta.cognition.entries;
    return overwritten && entries.length === 0;
});

test('认知只注入与在场角色/user/char 相关的条目', () => {
    const chat = makeChat();
    chat[0].horae_meta.scene = { location: '酒馆', characters_present: ['凛音'], atmosphere: '' };
    chat[0].horae_meta.cognition = {
        entries: [
            { id: 'c1', fact: '密道在书房', unknown: ['char'], enabled: true },
            { id: 'c2', fact: '隔壁镇已沦陷', unknown: ['路人甲'], enabled: true },
        ],
    };
    horaeManager.getChat = () => chat;
    settings.cognitionEnabled = true;
    const prompt = horaeManager.generateCompactPrompt(0);
    return prompt.includes('认知边界') && prompt.includes('密道在书房') && !prompt.includes('隔壁镇已沦陷');
});

// ── 关键台词 ──
test('解析 quote 行（说话人|台词|场合）', () => {
    const r = horaeManager.parseHoraeTag('<horae>\nquote:凛音|这就是我的答案。|决战前\n</horae>');
    return r?.quoteEntries?.length === 1
        && r.quoteEntries[0].speaker === '凛音'
        && r.quoteEntries[0].text === '这就是我的答案。'
        && r.quoteEntries[0].note === '决战前';
});

test('台词按原文去重（忽略标点）', () => {
    const chat = makeChat();
    horaeManager.getChat = () => chat;
    horaeManager._mergeQuotes([{ speaker: '凛音', text: '这就是我的答案。' }], 1);
    horaeManager._mergeQuotes([{ speaker: '凛音', text: '这就是我的答案' }], 2);
    return chat[0].horae_meta.quotes.entries.length === 1;
});

test('注入包含认知边界与关键台词（置顶带 ★）', () => {
    const chat = makeChat();
    chat[0].horae_meta.scene = { location: '酒馆', characters_present: ['凛音'], atmosphere: '' };
    chat[0].horae_meta.cognition = { entries: [{ id: 'c1', fact: '密道在书房', unknown: ['char'], enabled: true }] };
    chat[0].horae_meta.quotes = {
        entries: [
            { id: 'q1', speaker: '凛音', text: '这就是我的答案。', createdAt: 1, enabled: true },
            { id: 'q2', speaker: '凛音', text: '别回头。', createdAt: 2, enabled: true, pinned: true },
        ],
    };
    horaeManager.getChat = () => chat;
    settings.cognitionEnabled = true;
    settings.quotesEnabled = true;
    const prompt = horaeManager.generateCompactPrompt(0);
    return prompt.includes('认知边界') && prompt.includes('密道在书房')
        && prompt.includes('关键台词') && prompt.includes('这就是我的答案。')
        && prompt.includes('★凛音：「别回头。」');
});

test('认知/台词模块关闭时不注入', () => {
    const chat = makeChat();
    chat[0].horae_meta.cognition = { entries: [{ fact: '密道在书房', unknown: ['char'], enabled: true }] };
    chat[0].horae_meta.quotes = { entries: [{ text: '这就是我的答案。', createdAt: 1, enabled: true }] };
    horaeManager.getChat = () => chat;
    settings.cognitionEnabled = false;
    settings.quotesEnabled = false;
    const prompt = horaeManager.generateCompactPrompt(0);
    settings.cognitionEnabled = true;
    settings.quotesEnabled = true;
    return !prompt.includes('认知边界') && !prompt.includes('关键台词');
});

test('注入预算裁剪关键台词时保留 ★ 置顶与最新的', () => {
    const text = [
        '[关键台词]',
        '· 甲：「一」',
        '· 乙：「二」',
        '· 丙：「三」',
        '· ★丁：「四」',
        '· 戊：「五」',
        '· 己：「六」',
        '· 庚：「七」',
        '· 辛：「八」',
    ].join('\n');
    const out = applyInjectBudget(text, { lite: resolveLiteOptions({ liteInject: { quoteLimit: 3 } }) }).text;
    const kept = out.split('\n').filter(l => l.startsWith('· '));
    return kept.length === 3 && out.includes('★丁') && out.includes('辛') && !out.includes('「一」');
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
