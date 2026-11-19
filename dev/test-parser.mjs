/**
 * Horae-Lite dev test — parser tolerance & no-silent-loss.
 * Usage: node dev/test-parser.mjs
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
horaeManager.settings = { customSystemPrompt: '' };
horaeManager.context = { name1: '凛音', name2: '角色' };

const cases = [];

function test(name, fn) { cases.push([name, fn]); }

test('标准标签', () => {
    const r = horaeManager.parseHoraeTag('<horae>\ntime:10/1 15:00\nlocation:酒馆\ncharacters:凛音,艾伦\n</horae>');
    return r && r.timestamp.story_date === '10/1' && r.scene.location === '酒馆' && r.scene.characters_present.length === 2;
});

test('全角冒号', () => {
    const r = horaeManager.parseHoraeTag('<horae>\ntime：10/1 15:00\nlocation：酒馆\n</horae>');
    return r && r.timestamp.story_date === '10/1' && r.scene.location === '酒馆';
});

test('Markdown 加粗 + 列表符', () => {
    const r = horaeManager.parseHoraeTag('<horae>\n- **time:** 10/1 15:00\n- **location:** 酒馆二楼\n</horae>');
    return r && r.timestamp.story_date === '10/1' && r.scene.location === '酒馆二楼';
});

test('缺少闭合标签', () => {
    const r = horaeManager.parseHoraeTag('<horae>\ntime:10/1 15:00\nlocation:酒馆\ncharacters:凛音');
    return r && r.scene.location === '酒馆' && r.scene.characters_present.includes('凛音');
});

test('模板块 + 真实块合并', () => {
    const msg = '<horae>\ntime:日期 时间（必填）\nlocation:地点（必填）\ncharacters:角色名,逗号分隔（必填）\n</horae>\n'
        + '<horae>\ntime:10/1 15:00\nlocation:酒馆\ncharacters:凛音\n</horae>';
    const r = horaeManager.parseHoraeTag(msg);
    return r && r.scene.location === '酒馆' && r.timestamp.story_date === '10/1';
});

test('纯模板块 → null（不标记已解析）', () => {
    const r = horaeManager.parseHoraeTag('<horae>\ntime:日期 时间（必填）\nlocation:地点（必填）\n</horae>');
    return r === null;
});

test('思维链里的标签被忽略', () => {
    const r = horaeManager.parseHoraeTag('正文\n<think>\ntime:99/99 00:00\nlocation:思维链\n</think>\n<horae>\ntime:10/1 15:00\nlocation:酒馆\n</horae>');
    return r && r.scene.location === '酒馆' && r.timestamp.story_date === '10/1';
});

test('宽松解析：无标签但行首字段', () => {
    const r = horaeManager.parseLooseFormat('正文\n时间过去很久。\ntime:10/1 15:00\nlocation:酒馆\ncharacters:凛音');
    return r && r.scene.location === '酒馆';
});

test('宽松解析：正文里的随口 time: 不误判', () => {
    const r = horaeManager.parseLooseFormat('他问了一句 time: 现在是几点？然后继续走。');
    return r === null;
});

test('宽松解析：思维链字段不写入', () => {
    const r = horaeManager.parseLooseFormat('<think>\ntime:99/99\nlocation:思维链\n</think>\n正文内容');
    return r === null;
});

test('merge：有内容才写 absolute', () => {
    const parsed = horaeManager.parseHoraeTag('<horae>\ntime:10/1 15:00\nlocation:酒馆\n</horae>');
    const meta = horaeManager.mergeParsedToMeta(null, parsed);
    return !!meta.timestamp.absolute;
});

test('merge：空 meta 不写 absolute', () => {
    return createEmptyMeta().timestamp.absolute === '';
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
