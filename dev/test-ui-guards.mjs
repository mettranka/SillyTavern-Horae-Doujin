/**
 * Horae dev test —— 界面结构守卫
 *
 * 覆盖两类真实踩过的坑：
 *  1. 标签按钮的 data-tab 与内容容器 id 必须一一对应（改 HTML 时最容易漏）；
 *  2. 禁止对 .horae-tab-content 容器调用 jQuery 的 toggle/show/hide ——
 *     内容页靠 CSS `.horae-tab-content{display:none}` + `.active` 控制，
 *     jQuery 会把「被 CSS 隐藏」的元素写成内联 display:block，导致所有页面同时显示。
 */
import fs from 'node:fs';
import path from 'node:path';

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const html = fs.readFileSync(path.join(EXT, 'assets/templates/drawer.html'), 'utf8');
const js = fs.readFileSync(path.join(EXT, 'index.js'), 'utf8');
const css = fs.readFileSync(path.join(EXT, 'assets/styles/style.css'), 'utf8');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const staticTabs = [...html.matchAll(/class="horae-tab[^"]*"\s+data-tab="([^"]+)"/g)].map((m) => m[1]);
const staticContents = [...html.matchAll(/id="horae-tab-([A-Za-z0-9_-]+)"/g)]
    .map((m) => m[1])
    .filter((id) => !id.startsWith('btn-'));

test('每个 data-tab 都有对应的内容容器', () => {
    const missing = staticTabs.filter((t) => !staticContents.includes(t));
    if (missing.length) console.log('      缺少内容容器:', missing.join(', '));
    return missing.length === 0;
});

test('每个静态内容容器都有对应的标签按钮', () => {
    const orphan = staticContents.filter((c) => !staticTabs.includes(c));
    if (orphan.length) console.log('      孤儿内容容器:', orphan.join(', '));
    return orphan.length === 0;
});

test('标签按钮与内容容器不重名', () => {
    const dup = staticTabs.filter((t) => staticContents.includes(`btn-${t}`));
    return dup.length === 0;
});

test('CSS 仍用 display:none + .active 控制内容页（而不是内联样式）', () => {
    const hasNone = /\.horae-tab-content\s*\{[^}]*display:\s*none/.test(css);
    const hasActive = /\.horae-tab-content\.active\s*\{[^}]*display:\s*block/.test(css);
    if (!hasNone || !hasActive) console.log('      CSS 规则变了:', { hasNone, hasActive });
    return hasNone && hasActive;
});

test('禁止对内容容器调用 jQuery toggle/show/hide/fade*', () => {
    // 匹配 `$('#horae-tab-xxx').toggle(` / `.show(` 等，排除 -btn- 按钮
    const re = /\$\(\s*[`'"]#horae-tab-(?!btn-)([A-Za-z0-9_-]+)[`'"]\s*\)\s*\.(toggle|show|hide|fadeIn|fadeOut|slideToggle|slideDown|slideUp)\s*\(/g;
    const hits = [...js.matchAll(re)];
    if (hits.length) {
        for (const h of hits) console.log(`      第 ${js.slice(0, h.index).split('\n').length} 行: ${h[0].trim()}`);
    }
    return hits.length === 0;
});

test('模板拼接出的标签 id（`horae-tab-${…}`）也未被 toggle', () => {
    const re = /\$\(\s*`#horae-tab-\$\{[^}]+\}`\s*\)\s*\.(toggle|show|hide|fadeIn|fadeOut|slideToggle)\s*\(/g;
    const hits = [...js.matchAll(re)];
    if (hits.length) {
        for (const h of hits) console.log(`      第 ${js.slice(0, h.index).split('\n').length} 行: ${h[0].trim()}`);
    }
    return hits.length === 0;
});

test('新模块的四个标签按钮在 HTML 中默认 style=display:none', () => {
    const bad = ['canon', 'stats', 'cognition', 'quotes'].filter((t) => {
        const re = new RegExp(`id="horae-tab-btn-${t}"[^>]*style="display:\\s*none`);
        return !re.test(html);
    });
    if (bad.length) console.log('      未默认隐藏:', bad.join(', '));
    return bad.length === 0;
});

test('消息面板重建函数存在，且接到所有会新增元数据的路径上', () => {
    if (!/function rebuildAllMessagePanels\s*\(/.test(js)) {
        console.log('      缺少 rebuildAllMessagePanels()');
        return false;
    }
    // 扫描标签 / AI 扫描审阅 / 取消回滚 三条路径都必须重建面板，
    // 否则「补回元数据但气泡不出现」的老问题会复发
    const callSites = (js.match(/rebuildAllMessagePanels\(\)/g) || []).length;
    if (callSites < 4) console.log(`      调用点只有 ${callSites} 处（定义 1 + 至少 3 处调用）`);
    return callSites >= 4;
});

test('addMessagePanel 仍要求元数据（气泡只在有 horae_meta 时出现）', () => {
    return /const meta = horaeManager\.getMessageMeta\(messageIndex\);\s*\n\s*if \(!meta\) return;/.test(js);
});

let pass = 0, fail = 0;
for (const [name, fn] of cases) {
    try {
        if (fn()) { pass++; console.log('ok   ', name); }
        else { fail++; console.log('FAIL ', name); }
    } catch (err) {
        fail++;
        console.log('ERR  ', name, '-', err.message);
    }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
