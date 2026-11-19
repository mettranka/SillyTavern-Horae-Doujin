/**
 * Horae-Lite dev test — item junk rules.
 * Usage: node dev/test-itemrules.mjs
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

globalThis.window = globalThis;
globalThis.document = { documentElement: { lang: 'zh-CN' }, querySelector: () => null };
Object.defineProperty(globalThis, 'navigator', { value: { languages: ['zh-CN'], language: 'zh-CN' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.fetch = async () => { throw new Error('stub'); };

const { isJunkItem } = await import(pathToFileURL(path.join(EXT, 'core/horaeManager.js')).href);

const cases = [
    ['纸巾', { holder: 'U' }, true],
    ['湿纸巾(2张)', {}, true],
    ['灰尘', {}, true],
    ['石子', { importance: '!' }, false],
    ['石头', { description: '刻着符文的黑曜石，能开启地窖' }, false],
    ['钥匙', {}, false],
    ['铁剑', { description: '' }, false],
    ['餐巾纸(已消耗)', { importance: '!!' }, false],
    ['水杯', { description: 'C送的水晶杯，杯底刻着生日祝福' }, false],
];

let pass = 0, fail = 0;
for (const [name, info, expected] of cases) {
    const got = isJunkItem(name, info);
    const ok = got === expected;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> junk=${got} (expected ${expected})`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
