/**
 * Horae-Lite P6 —— 改前 / 改后实测对比
 *
 * 用同一批真实存档，分别跑：
 *   改前  = v1.15.1 基线（git tag `backup/pre-rpg-cleanup` 之前的 c26dd5a）
 *   仅预算 = 当前版本，只开注入预算，不做物品清理
 *   改后  = 当前版本，物品清理 + 注入预算（用户实际拿到的配置）
 *
 * 用法：
 *   node dev/p6-compare.mjs [baselineExtDir]
 *   HORAE_BASELINE=<dir> node dev/p6-compare.mjs
 * 基线目录 = `git worktree add <dir> c26dd5a` 创建出来的那份 v1.15.1。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DATA = path.resolve(EXT, '../..');
const CHATS = path.join(DATA, 'chats');
const BASELINE = path.resolve(process.argv[2] || process.env.HORAE_BASELINE || path.join(DATA, '..', 'horae-baseline'));

if (!fs.existsSync(path.join(BASELINE, 'core/horaeManager.js'))) {
    console.error(`baseline not found: ${BASELINE}\n先执行： git worktree add <dir> c26dd5a`);
    process.exit(1);
}

// ── 浏览器环境桩 ──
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

const load = async (dir) => (await import(pathToFileURL(path.join(dir, 'core/horaeManager.js')).href)).horaeManager;
const baseMgr = await load(BASELINE);
const curMgr = await load(EXT);

// ── 设置 ──
const rawSettings = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf-8')).extension_settings.horae;

/** 基线：原样（多余的 lite 键会被 v1.15.1 忽略） */
const baseSettings = { ...rawSettings };

/** 当前：按新版默认值补齐（等价于新装用户 / 推荐配置） */
const curSettings = {
    ...rawSettings,
    canonEnabled: true,
    statsEnabled: true,
    cognitionEnabled: true,
    quotesEnabled: true,
    liteInject: {
        enabled: true,
        rulesProfile: 'lite',
        maxChars: 4200,
        itemLimit: 40,
        npcLimit: 15,
        agendaLimit: 12,
        timelineImportantLimit: 30,
        timelineNormalLimit: 5,
        quoteLimit: 6,
        recallMaxChars: 1200,
        skipAntiParaphrase: true,
    },
    liteCleanup: {
        enabled: true,
        staleTurns: 30,
        keepImportant: true,
        junkFilter: true,
        junkWords: '',
    },
};

// ── 存档枚举 ──
const files = [];
for (const dir of fs.readdirSync(CHATS, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const p = path.join(CHATS, dir.name);
    for (const f of fs.readdirSync(p)) if (f.endsWith('.jsonl')) files.push(path.join(p, f));
}

const readChat = (file) => {
    const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/).filter(Boolean);
    const chat = [];
    for (let i = 1; i < lines.length; i++) {
        try { chat.push(JSON.parse(lines[i])); } catch { /* 跳过坏行 */ }
    }
    return chat;
};

const measure = (mgr, settings, file, { prune = false } = {}) => {
    const chat = readChat(file);
    mgr.getChat = () => chat;
    mgr.settings = settings;
    if (prune) {
        try { mgr.pruneItems({ staleTurns: 30, keepImportant: true }); } catch { /* 旧数据不应抛错 */ }
    }
    return mgr.generateCompactPrompt(0).length;
};

let ok = 0;
let fail = 0;
const failures = [];
const rows = [];
let totalBefore = 0, totalBudget = 0, totalAfter = 0;

for (const file of files) {
    const name = path.basename(file);
    try {
        const before = measure(baseMgr, baseSettings, file);
        const budget = measure(curMgr, { ...curSettings, liteCleanup: { ...curSettings.liteCleanup, enabled: false } }, file);
        const after = measure(curMgr, curSettings, file, { prune: true });
        totalBefore += before; totalBudget += budget; totalAfter += after;
        rows.push({ name, before, budget, after });
        ok++;
    } catch (err) {
        fail++;
        failures.push([name, err.message]);
    }
}

const tok = (n) => Math.round(n / 1.5);
const pct = (from, to) => (from > 0 ? (100 * (1 - to / from)).toFixed(1) : '0.0');

console.log(`files: ${files.length}  ok: ${ok}  fail: ${fail}`);
console.log('');
console.log('| 范围 | 改前 v1.15.1 | 仅预算 | 改后（清理+预算） | 降幅 |');
console.log('| --- | ---: | ---: | ---: | ---: |');
console.log(`| 全部 ${ok} 份存档 data prompt 合计 | ${totalBefore.toLocaleString()} | ${totalBudget.toLocaleString()} | ${totalAfter.toLocaleString()} | **-${pct(totalBefore, totalAfter)}%** |`);
console.log(`| 折合 token（≈chars/1.5） | ${tok(totalBefore).toLocaleString()} | ${tok(totalBudget).toLocaleString()} | ${tok(totalAfter).toLocaleString()} | **-${pct(tok(totalBefore), tok(totalAfter))}%** |`);
console.log(`| 单局平均 | ${Math.round(totalBefore / ok).toLocaleString()} | ${Math.round(totalBudget / ok).toLocaleString()} | ${Math.round(totalAfter / ok).toLocaleString()} | **-${pct(Math.round(totalBefore / ok), Math.round(totalAfter / ok))}%** |`);
console.log('');
console.log('体量最大的 10 局：');
console.log('');
console.log('| 聊天 | 改前 | 仅预算 | 改后 | 降幅 |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const r of [...rows].sort((a, b) => b.before - a.before).slice(0, 10)) {
    console.log(`| ${r.name.replace(/\.jsonl$/, '')} | ${r.before.toLocaleString()} | ${r.budget.toLocaleString()} | ${r.after.toLocaleString()} | -${pct(r.before, r.after)}% |`);
}
const improved = rows.filter((r) => r.after < r.before).length;
const unchanged = rows.filter((r) => r.after === r.before).length;
const worse = rows.filter((r) => r.after > r.before);
console.log('');
console.log(`变小的存档: ${improved}  持平: ${unchanged}  变大: ${worse.length}`);
if (worse.length) {
    console.log('变大的（应排查）：');
    for (const r of worse.slice(0, 10)) console.log(`  ${r.before} -> ${r.after}  ${r.name}`);
}
if (failures.length) {
    console.log('FAILURES:');
    for (const [n, e] of failures.slice(0, 20)) console.log('  ', n, e);
    process.exitCode = 1;
}
