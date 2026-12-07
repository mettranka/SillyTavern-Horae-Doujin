/**
 * Horae - 注入预算（Lite）
 *
 * 目标：在不删除任何存档数据的前提下，限制每次请求注入的字符数。
 * 做法：generateCompactPrompt 先按原逻辑生成完整文本，再由本模块按分区裁剪：
 *   1) 分区条数上限（物品 / NPC / 待办 / 剧情轨迹）
 *   2) 全文字符预算（超出后按“待办 > NPC > 物品 > 一般事件 > 重要事件”的顺序丢弃）
 * 摘要（📋）与状态头部永不被裁剪——它们才是“记忆”的压缩载体。
 *
 * 纯函数模块，不依赖 SillyTavern，便于用真实存档做回归测试。
 */

export const LITE_DEFAULTS = Object.freeze({
    enabled: true,
    maxChars: 4200,          // data prompt 上限（不含规则）
    itemLimit: 40,
    npcLimit: 15,
    agendaLimit: 12,
    timelineImportantLimit: 30,
    timelineNormalLimit: 5,
    quoteLimit: 6,           // 关键台词段条数上限
    recallMaxChars: 1200,    // 向量召回段上限
    // 全局裁剪时的保底条数，避免某一类被清空
    floors: Object.freeze({ agenda: 3, npc: 5, items: 8, important: 5, normal: 0, quotes: 2 }),
});

const SECTION_RES = {
    items: /物品清单|Item List|アイテムリスト|아이템 목록|Список предметов/i,
    npc: /已知NPC|Known NPCs|既知NPC|알려진\s*NPC|Известные\s+NPC/i,
    timeline: /剧情轨迹|Story Timeline|ストーリー軌跡|스토리\s*궤적|Сюжетная\s+линия/i,
    agenda: /待办事项|Agenda|予定事項|할\s*일\s*목록|Список\s+дел/i,
    quotes: /关键台词|Key Quotes|名台詞|명대사|Цитаты/i,
};

const ITEM_LINE = /^#\d+\s/;
const NPC_LINE = /^N\d+\s/;
const AGENDA_LINE = /^·\s/;
const TL_SUMMARY = /^📋/;
const TL_IMPORTANT = /^[★●]/;
const TL_NORMAL = /^○/;
const QUOTE_LINE = /^·\s/;

/** 截断任意注入文本到字符预算（按整行保留，尾部补提示） */
export function capTextToBudget(text, maxChars, note) {
    if (!text) return text;
    const limit = Number(maxChars);
    if (!Number.isFinite(limit) || limit <= 0 || String(text).length <= limit) return text;
    const lines = String(text).split('\n');
    const out = [];
    let used = 0;
    for (const line of lines) {
        if (used + line.length + 1 > limit) break;
        out.push(line);
        used += line.length + 1;
    }
    return out.join('\n') + '\n' + (typeof note === 'function' ? note() : '…');
}

export function resolveLiteOptions(settings = {}) {
    const raw = settings && typeof settings.liteInject === 'object' && settings.liteInject
        ? settings.liteInject
        : {};
    const num = (value, fallback) => {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    };
    const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)));

    return {
        enabled: raw.enabled !== false,
        maxChars: clamp(num(raw.maxChars, LITE_DEFAULTS.maxChars), 600, 200000),
        itemLimit: clamp(num(raw.itemLimit, LITE_DEFAULTS.itemLimit), 0, 2000),
        npcLimit: clamp(num(raw.npcLimit, LITE_DEFAULTS.npcLimit), 0, 500),
        agendaLimit: clamp(num(raw.agendaLimit, LITE_DEFAULTS.agendaLimit), 0, 200),
        timelineImportantLimit: clamp(num(raw.timelineImportantLimit, LITE_DEFAULTS.timelineImportantLimit), 0, 1000),
        timelineNormalLimit: clamp(num(raw.timelineNormalLimit, LITE_DEFAULTS.timelineNormalLimit), 0, 200),
        quoteLimit: clamp(num(raw.quoteLimit, LITE_DEFAULTS.quoteLimit), 0, 200),
        recallMaxChars: clamp(num(raw.recallMaxChars, LITE_DEFAULTS.recallMaxChars), 0, 20000),
        floors: { ...LITE_DEFAULTS.floors, ...(raw.floors || {}) },
    };
}

function classifyHeader(line) {
    const m = /^\s*\[([^\[\]]{1,60})\]\s*(?:\([^)]*\))?\s*$/.exec(line);
    if (!m) return null;
    const label = m[1];
    for (const [kind, re] of Object.entries(SECTION_RES)) {
        if (re.test(label)) return kind;
    }
    return null;
}

function itemImportance(line) {
    if (/\[(关键|關鍵|critical)\]/i.test(line)) return 2;
    if (/\[(重要|important)\]/i.test(line)) return 1;
    return 0;
}

function entryKind(section, line) {
    if (section === 'items') return ITEM_LINE.test(line) ? 'item' : 'other';
    if (section === 'npc') return NPC_LINE.test(line) ? 'npc' : 'other';
    if (section === 'agenda') return AGENDA_LINE.test(line) ? 'agenda' : 'other';
    if (section === 'quotes') return QUOTE_LINE.test(line) ? 'quote' : 'other';
    if (section === 'timeline') {
        if (TL_SUMMARY.test(line)) return 'summary';
        if (TL_IMPORTANT.test(line)) return 'important';
        if (TL_NORMAL.test(line)) return 'normal';
        return 'other';
    }
    return 'other';
}

/**
 * @param {string} text 原始注入文本
 * @param {object} options
 * @param {object} options.lite resolveLiteOptions() 结果
 * @param {string[]} [options.present] 在场角色名
 * @param {string[]} [options.pinned] 置顶 NPC 名
 * @param {(kind:string, count:number)=>string} [options.note] 省略提示文案
 * @returns {{text:string, omitted:Record<string,number>, chars:number}}
 */
export function applyInjectBudget(text, options = {}) {
    const lite = options.lite || resolveLiteOptions({});
    const present = new Set((options.present || []).filter(Boolean));
    const pinned = new Set((options.pinned || []).filter(Boolean));
    const note = typeof options.note === 'function' ? options.note : (kind, n) => `…（+${n}）`;

    if (!text) return { text: '', omitted: {}, chars: 0 };

    const lines = String(text).split('\n');
    const rows = [];
    let section = 'head';

    for (const line of lines) {
        const header = classifyHeader(line);
        if (header) section = header;
        const kind = header ? 'header' : entryKind(section, line);
        rows.push({ line, section, kind, dropped: false });
    }

    const isProtected = (row) => row.kind === 'header'
        || row.kind === 'summary'
        || row.kind === 'other'
        || row.section === 'head';

    // ── 1) 分区条数上限 ─────────────────────────────
    const capSection = (sectionName, limit, rankFn) => {
        const list = rows.filter(r => r.section === sectionName
            && !isProtected(r)
            && ['item', 'npc', 'agenda', 'important', 'normal', 'quote'].includes(r.kind));
        if (list.length <= limit) return;
        const sorted = [...list].sort(rankFn);
        const dropCount = list.length - limit;
        for (let i = 0; i < dropCount; i++) sorted[i].dropped = true;
    };

    const indexOf = new Map(rows.map((r, i) => [r, i]));

    capSection('items', lite.itemLimit, (a, b) => {
        const imp = itemImportance(a.line) - itemImportance(b.line);
        if (imp !== 0) return imp;
        return indexOf.get(a) - indexOf.get(b); // 先丢最早的
    });

    capSection('npc', lite.npcLimit, (a, b) => {
        const isPresent = (r) => {
            const m = /^N\d+\s+([^｜=@~]+)/.exec(r.line);
            const name = m ? m[1].trim() : '';
            return name && (present.has(name) || pinned.has(name)) ? 1 : 0;
        };
        const p = isPresent(a) - isPresent(b);
        if (p !== 0) return p;
        return indexOf.get(a) - indexOf.get(b);
    });

    capSection('agenda', lite.agendaLimit, (a, b) => {
        const dated = (r) => (/^·\s*\S*\d/.test(r.line) ? 1 : 0);
        const d = dated(a) - dated(b);
        if (d !== 0) return d;
        return indexOf.get(a) - indexOf.get(b);
    });

    // timeline 里的 important / normal 分属不同 kind，需分别裁剪
    const capTimelineKind = (kind, limit) => {
        const list = rows.filter(r => r.section === 'timeline' && r.kind === kind && !r.dropped);
        if (list.length <= limit) return;
        const sorted = [...list].sort((a, b) => indexOf.get(a) - indexOf.get(b));
        for (let i = 0; i < list.length - limit; i++) sorted[i].dropped = true;
    };
    capTimelineKind('important', lite.timelineImportantLimit);
    capTimelineKind('normal', lite.timelineNormalLimit);

    // 关键台词：置顶的（带 ★）最后丢，其余按时间从旧到新丢
    capSection('quotes', lite.quoteLimit, (a, b) => {
        const pinned = (r) => (r.line.includes('★') ? 1 : 0);
        const p = pinned(a) - pinned(b);
        if (p !== 0) return p;
        return indexOf.get(a) - indexOf.get(b);
    });

    // ── 2) 字符预算（只约束“可裁剪内容”，📋 摘要不计入也不裁剪） ──
    const sizeOf = () => rows.reduce((n, r) => (r.dropped ? n : n + r.line.length + 1), 0);
    let total = sizeOf();
    const summaryChars = rows.reduce(
        (n, r) => (r.kind === 'summary' && !r.dropped ? n + r.line.length + 1 : n), 0);
    // 摘要属于压缩记忆，永远保留；预算只针对其余部分，因此目标值 = 预算 + 摘要
    const targetTotal = lite.maxChars + summaryChars;

    if (total > targetTotal) {
        const sacrificeOrder = { quotes: 0, agenda: 1, npc: 2, items: 3, normal: 4, important: 5 };
        const remainingFloors = { ...lite.floors };
        const keyOf = (r) => (r.section === 'timeline' ? r.kind : r.section);
        const droppable = rows
            .map((r, i) => ({ r, i }))
            .filter(({ r }) => !r.dropped && !isProtected(r) && keyOf(r) in sacrificeOrder)
            .sort((a, b) => {
                const s = sacrificeOrder[keyOf(a.r)] - sacrificeOrder[keyOf(b.r)];
                return s !== 0 ? s : a.i - b.i;
            });

        for (const { r } of droppable) {
            if (total <= targetTotal) break;
            const floorKey = keyOf(r);
            const remaining = rows.filter(x => x.section === r.section && x.kind === r.kind && !x.dropped).length;
            if (remaining <= (remainingFloors[floorKey] ?? 0)) continue;
            r.dropped = true;
            total -= r.line.length + 1;
        }
    }

    // ── 3) 重建文本 + 省略提示 ──────────────────────
    const omitted = {};
    const out = [];
    let i = 0;
    while (i < rows.length) {
        const row = rows[i];
        if (row.kind !== 'header') {
            if (!row.dropped) out.push(row.line);
            i++;
            continue;
        }
        // header：输出后收集本节被裁掉的条数，在下一 header 前补一行提示
        out.push(row.line);
        let j = i + 1;
        const counted = {};
        const kept = [];
        while (j < rows.length && rows[j].kind !== 'header') {
            const r = rows[j];
            if (r.dropped) counted[r.kind] = (counted[r.kind] || 0) + 1;
            else kept.push(r.line);
            j++;
        }
        for (const line of kept) out.push(line);
        let extra = 0;
        for (const [kind, n] of Object.entries(counted)) {
            if (!n) continue;
            omitted[kind] = (omitted[kind] || 0) + n;
            out.push(note(kind, n));
            extra++;
        }
        i = j;
    }

    const result = out.join('\n');
    return { text: result, omitted, chars: result.length };
}
