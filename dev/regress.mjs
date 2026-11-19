/**
 * Horae-Lite dev harness — regression over every existing chat.
 * Verifies the Lite budget never throws on legacy data and reports savings.
 * Usage: node dev/regress.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DATA = path.resolve(EXT, '../..');
const CHATS = path.join(DATA, 'chats');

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
const { resolveLiteOptions } = await import(pathToFileURL(path.join(EXT, 'core/injectBudget.js')).href);

const settings = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf-8')).extension_settings.horae;
settings.liteInject = { enabled: true, rulesProfile: 'lite', ...(settings.liteInject || {}) };
settings.liteCleanup = { enabled: true, junkFilter: true, ...(settings.liteCleanup || {}) };
settings.liteInject = { ...resolveLiteOptions(settings), enabled: false };

const files = [];
for (const dir of fs.readdirSync(CHATS, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const p = path.join(CHATS, dir.name);
    for (const f of fs.readdirSync(p)) {
        if (f.endsWith('.jsonl')) files.push(path.join(p, f));
    }
}

let ok = 0, fail = 0, totalBefore = 0, totalAfter = 0, totalPruned = 0;
const failures = [];
const before = [];
const t0 = performance.now();

for (const file of files) {
    let chat;
    try {
        const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/).filter(Boolean);
        chat = [];
        for (let i = 1; i < lines.length; i++) {
            try { chat.push(JSON.parse(lines[i])); } catch { /* skip broken line */ }
        }
    } catch (err) {
        fail++; failures.push([file, 'read: ' + err.message]); continue;
    }
    horaeManager.getChat = () => chat;
    try {
        settings.liteInject.enabled = false;
        horaeManager.settings = settings;
        const raw = horaeManager.generateCompactPrompt(0);
        settings.liteInject.enabled = true;
        const lite = horaeManager.generateCompactPrompt(0);
        // Lite 清理：黑名单机制在旧存档上不能抛错
        const prune = horaeManager.pruneItems({ staleTurns: 30, keepImportant: true });
        const afterPrune = horaeManager.generateCompactPrompt(0);
        totalBefore += raw.length;
        totalAfter += lite.length;
        totalPruned += prune.purged.length;
        if (raw.length > 3000) before.push([raw.length, afterPrune.length, path.basename(file)]);
        ok++;
    } catch (err) {
        fail++;
        failures.push([file, err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err)]);
    }
}

console.log('files:', files.length, ' ok:', ok, ' fail:', fail, ` time: ${((performance.now() - t0) / 1000).toFixed(1)}s`);
console.log('stale items purged across all chats:', totalPruned);
if (totalBefore > 0) {
    console.log(`data prompt total: ${totalBefore} -> ${totalAfter} chars (${(100 * (1 - totalAfter / totalBefore)).toFixed(1)}% saved)`);
}
before.sort((a, b) => b[0] - a[0]);
console.log('top 8 chats by raw size:');
for (const [r, l, n] of before.slice(0, 8)) console.log(`  ${r} -> ${l}  (${(100 * (1 - l / r)).toFixed(0)}%)  ${n}`);
if (failures.length) {
    console.log('FAILURES:');
    for (const [f, e] of failures.slice(0, 20)) console.log('  ', f, '\n     ', e);
    process.exitCode = 1;
}
