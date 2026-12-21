// solve/blocks — preserve physical line numbers while checking indented cases and numbered sections.

import { msg } from '../i18n/index.js';
import { definitionOf } from './bindings.js';
import { mergeCases, workLine } from './branches.js';
import { equalAtPair } from './pairs.js';
import { showPairs } from './systemcheck.js';
import { comparable } from './student.js';

const invalid = (code) => ({ kind: 'invalid', code, feedback: msg(`solve.student.${code}`) });
const unknown = () => ({ kind: 'unsupported', code: 'unknown', feedback: msg('solve.student.unknown') });
const caseStart = () => ({ kind: 'correct', code: 'case-start', feedback: msg('solve.student.caseStart') });
const sectionStart = () => ({ kind: 'correct', code: 'section-start', feedback: msg('solve.student.sectionStart') });

// Indentation only has meaning after a header. Outside a block it is just formatting.
// Keep the original leading whitespace: parser offsets are measured in the submitted line.
function outline(input) {
    const lines = typeof input === 'string' ? input.split(/\r\n?|\n/) : Array.isArray(input) ? input : [];
    const root = { indent: -1, children: [] };
    const stack = [root];
    for (const [index, raw] of lines.entries()) {
        const string = typeof raw === 'string';
        if (string && !raw.trim()) continue;
        const indent = string ? raw.match(/^\s*/)[0].replaceAll('\t', '    ').length : 0;
        const header = string && /[:：]\s*$/.test(raw);
        const value = header ? raw.replace(/[:：]\s*$/, '') : raw;
        const section = string && /^\s*(\d+)\)\s*$/.exec(value);
        const item = { value, indent, line: index + 1, header, section: section ? Number(section[1]) : null, children: [] };
        while (stack.at(-1).indent >= indent) stack.pop();
        stack.at(-1).children.push(item);
        if (header || section) stack.push(item);
    }
    return root.children;
}

// An equation such as x=2: selects all pairs with x=2. Nothing about y is inferred
// in the displayed work. Each indented equation must recover exactly the selected pairs.
function selectCase(base, row) {
    if (row.kind) return row;
    if (base.system?.pairs && row.join === 'and' && row.branches.length === 1) {
        const condition = row.branches[0].node;
        if (condition.type !== 'rel' || condition.op !== '=') return unknown();
        const matches = base.system.pairs.map((pair) => equalAtPair(condition, pair));
        if (matches.includes(null)) return unknown();
        const pairs = base.system.pairs.filter((_, i) => matches[i]);
        if (!pairs.length) return { kind: 'incorrect', code: 'empty-case', feedback: msg('solve.student.emptyCase') };
        return { ...row, condition: row.branches[0], system: { pairs, empty: false, nonlinear: true } };
    }
    if (base.system?.pairs && row.system?.pairs) return row;
    if (base.periodic && row.arcs) return row;
    if (base.arcs && (row.arcs || row.periodic || row.set?.isEmpty() || row.set?.isAll())) return row;
    if (base.periodic && (row.periodic || row.set?.isEmpty())) return row;
    if (base.set && row.set && comparable(base.set, row.set)) return row;
    return unknown();
}

function isCase(item) {
    return item.header && item.section === null && !/^\s*\d+\)/.test(item.value);
}

export function readWork(input, ctx, compare) {
    const entries = [];
    let missing;
    function read(item, previous, scope) {
        ctx.afterRelation = !!(previous?.set || previous?.arcs || previous?.periodic);
        ctx.periodic = !!(previous?.arcs || previous?.periodic || ctx.range);
        return workLine(item.value, scope.names ? { ...ctx, names: scope.names } : ctx, previous, scope);
    }
    function emit(item, row, from, scope, result) {
        const current = { ...row, line: item.line, depth: scope.depth, caseLine: scope.caseLine, header: item.header || item.section !== null };
        entries.push({ row: current, from, result });
        return current;
    }
    function cases(items, base, scope, next) {
        const headers = [];
        const ends = [];
        let issue = false;
        let lastHeader;
        for (const item of items) {
            const parsed = read(item, base, { names: scope.names, selecting: !!base.system?.pairs });
            const selected = selectCase(base, parsed);
            let result = selected.kind ? selected : caseStart();
            if (!selected.kind) {
                // A case can narrow the parent, but can never invent solutions.
                const combined = mergeCases([base, selected]);
                const check = compare(base, combined, ctx.v ?? 'x');
                if (check.kind !== 'correct') result = check;
                headers.push(selected);
            }
            if (selected.condition && !item.children.length && item === items.at(-1) && next && !isCase(next)) result = invalid('indent');
            if (result.kind !== 'correct') issue = true;
            const head = emit(item, { ...parsed, ...selected }, base, scope, result);
            lastHeader = entries.at(-1);
            const inner = { names: scope.names, depth: scope.depth + 1, caseLine: item.line, condition: selected.condition };
            ends.push(visit(item.children, head, inner));
        }
        const last = ends.at(-1);
        if (issue || ends.some((r) => r.kind)) return last;
        const coverage = compare(base, mergeCases(headers), ctx.v ?? 'x');
        if (coverage.kind !== 'correct') {
            if (
                coverage.code === 'lost-pairs' ||
                ['lost-series', 'lost-arcs', 'missing-boundary'].includes(coverage.code) ||
                (coverage.lost && !coverage.lost.isEmpty() && coverage.added?.isEmpty())
            ) {
                missing ??= lastHeader.row.line;
                const { lostPairs } = coverage;
                lastHeader.result = lostPairs?.length
                    ? { kind: 'conditional', code: 'missing-cases', lostPairs, feedback: msg('solve.student.missingPairCases', { lost: showPairs(lostPairs) }) }
                    : { kind: 'conditional', code: 'missing-cases', feedback: msg('solve.student.missingCases') };
            } else lastHeader.result = coverage;
            return { ...base, line: last.line };
        }
        return { ...mergeCases(ends), line: last.line };
    }
    function visit(items, previous, scope) {
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const target = scope.part && previous?.join === 'or' ? previous.branches[scope.part - 1] : previous;
            const binding = definitionOf(item.value, target, ctx, scope.names);
            if (binding) {
                const { formula, written, definition, names, result } = binding;
                const row = definition ? { ...previous, part: undefined, definition, written, formula } : { ...result, formula };
                previous = emit(item, row, previous, scope, result);
                if (item.header) {
                    previous = visit(item.children, previous, { ...scope, names, depth: scope.depth + 1 });
                } else if (names) scope = { ...scope, names };
                continue;
            }
            if (isCase(item) && !previous?.kind && (previous?.set || previous?.arcs || previous?.periodic || previous?.system?.pairs)) {
                const start = i;
                while (items[i + 1]?.indent === item.indent && isCase(items[i + 1]) && !definitionOf(items[i + 1].value, previous, ctx, scope.names)) i++;
                previous = cases(items.slice(start, i + 1), previous, scope, items[i + 1]);
                continue;
            }
            if (item.section !== null) {
                const part = item.section;
                const target = previous?.branches?.[part - 1];
                const error = !target ? invalid('part') : !item.children.length ? invalid('indent') : null;
                const row = error ?? { ...previous, part, formula: target.formula };
                previous = emit(item, row, previous, scope, error ?? sectionStart());
                previous = visit(item.children, previous, { ...scope, part, depth: scope.depth + 1 });
                continue;
            }
            const row = read(item, previous, scope);
            previous = emit(item, row, previous, scope);
            if (item.children.length) previous = visit(item.children, previous, { ...scope, part: row.part ?? scope.part, depth: scope.depth + 1 });
        }
        return previous;
    }
    const last = visit(outline(input), undefined, { depth: 0 });
    return { entries, last, missing };
}
