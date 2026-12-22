// solve/blocks — preserve physical line numbers while checking indented cases and numbered sections.

import { eachLanguage, inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { definitionOf } from './bindings.js';
import { mergeCases, workLine } from './branches.js';
import { equalAtPair } from './pairs.js';
import { showPairs } from './systemcheck.js';
import { intervalTex, IntervalSet } from './intervals.js';
import { orderInput, varyingPower } from './logorder.js';
import { variableSquareRoot } from './radicalorder.js';
import { freeVars } from '../core/ast.js';
import { comparable, studentLine } from './student.js';

const invalid = (code) => ({ kind: 'invalid', code, feedback: msg(`solve.student.${code}`) });
const unknown = () => ({ kind: 'unsupported', code: 'unknown', feedback: msg('solve.student.unknown') });
const caseStart = () => ({ kind: 'correct', code: 'case-start', feedback: msg('solve.student.caseStart') });
const sectionStart = () => ({ kind: 'correct', code: 'section-start', feedback: msg('solve.student.sectionStart') });

// Indentation only has meaning after a header. Outside a block it is just formatting.
// Keep the original leading whitespace: parser offsets are measured in the submitted line.
export function outline(input) {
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

// A domain declaration retains the current inequality. Later lines
// may use that restriction, but an explicit answer must include it.
const domainPrefix = new RegExp('^\\s*(?:' + wordsPattern('domain') + ')\\s*[:：]\\s*', 'i');
// A domain declaration describes all admissible inputs, even those that
// do not solve the system. Checking just the surviving pairs is insufficient.
function coordinateDomainLine(source, guards, previous, ctx) {
    const pieces = source.split(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧|;', 'i'));
    const claims = pieces.map((s) => studentLine(s, { lang: ctx.lang }));
    const wanted = guards.map((g) => studentLine(g, { lang: ctx.lang }));
    const formula = (rows) => eachLanguage((l) => rows.map((r) => inLanguage(r.formula, l)).join(',\\quad '));
    const variable = (r) => freeVars(r.node)[0];
    if ([...claims, ...wanted].some((r) => !r.set || !r.node || !ctx.vars.includes(variable(r)))) return { row: previous, result: unknown() };
    const compared = ctx.vars.map((v) => {
        const a = wanted.find((r) => variable(r) === v)?.set ?? IntervalSet.all();
        let b = IntervalSet.all();
        for (const r of claims.filter((r) => variable(r) === v)) {
            if (!comparable(b, r.set)) return null;
            b = b.intersect(r.set);
        }
        return comparable(a, b) ? a.minus(b).isEmpty() && b.minus(a).isEmpty() : null;
    });
    if (compared.includes(null)) return { row: previous, result: unknown() };
    const result = compared.every(Boolean)
        ? { kind: 'correct', code: 'stated-domain', feedback: msg('solve.student.domainAccepted') }
        : { kind: 'incorrect', code: 'wrong-domain', feedback: msg('solve.systems.logDomain', { expected: formula(wanted) }) };
    return { row: { ...previous, domainClaim: true, formula: formula(claims) }, result };
}

function domainLine(item, previous, scope, ctx) {
    if ((!scope.problemDomain && !scope.coordinateDomain) || scope.depth || item.header || typeof item.value !== 'string') return null;
    const prefix = domainPrefix.exec(item.value);
    if (!prefix) return null;
    if (scope.coordinateDomain) return coordinateDomainLine(item.value.slice(prefix[0].length), scope.coordinateDomain, previous, ctx);
    const claim = workLine(item.value.slice(prefix[0].length), { ...ctx, afterRelation: true });
    if (claim.kind) return { row: claim, result: { ...claim, pos: claim.pos == null ? undefined : claim.pos + prefix[0].length } };
    const expected = scope.problemDomain;
    if (!claim.set || !comparable(expected, claim.set)) return { row: claim, result: unknown() };
    const lost = expected.minus(claim.set),
        added = claim.set.minus(expected);
    const ok = lost.isEmpty() && added.isEmpty();
    if (ok) scope.region = expected;
    const result = ok
        ? { kind: 'correct', code: 'stated-domain', feedback: msg('solve.student.domainAccepted') }
        : {
              kind: 'incorrect',
              code: 'wrong-domain',
              feedback: msg(scope.correction, { expected: (l) => ctx.v + ' \\in ' + intervalTex(expected, l) }),
              lost,
              added,
          };
    const row = { ...previous, formula: eachLanguage((l) => 'D = ' + intervalTex(claim.set, l)), domainClaim: true, written: claim.node };
    return { row, result };
}
function restrict(row, region) {
    if (!region || !row.set || row.kind) return row;
    if (!comparable(region, row.set)) return { ...row, ...unknown() };
    const set = region.intersect(row.set);
    return {
        ...row,
        set,
        domain: row.domain ? row.domain.intersect(region) : region,
        limited: !row.set.minus(region).isEmpty(),
        branches: row.branches?.map((b) => restrict(b, region)),
    };
}

export function readWork(items, ctx, compare) {
    const entries = [];
    let missing;
    function read(item, previous, scope) {
        ctx.afterRelation = !!(previous?.set || previous?.arcs || previous?.periodic);
        ctx.periodic = !!(previous?.arcs || previous?.periodic || ctx.range);
        const row = workLine(item.value, scope.names ? { ...ctx, names: scope.names } : ctx, previous, scope);
        // A written interval set is already a proposed answer. At the
        // top level it must respect the domain without implicit clipping.
        return !scope.depth && row.set && !row.node && !row.branches ? row : restrict(row, scope.region);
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
            // A sign case (x<0, x>=0, ...) is a hypothesis, not an answer.
            // Compare every child on this part of the original domain.
            const limit = scope.region ?? scope.problemDomain;
            const hypothesis = scope.problemDomain && parsed.set && !parsed.kind && comparable(parsed.set, limit) && comparable(parsed.set, base.set);
            const region = hypothesis ? limit.intersect(parsed.set) : undefined;
            const selected = hypothesis
                ? { ...restrict(base, region), formula: parsed.formula, written: parsed.node, caseAssumption: true }
                : selectCase(base, parsed);
            let result = selected.kind ? selected : caseStart();
            if (!selected.kind) {
                // A case can narrow the parent, but can never invent solutions.
                const combined = mergeCases([base, selected]);
                const check = compare(base, combined, ctx.v ?? 'x');
                if (check.kind !== 'correct') result = check;
                headers.push(selected);
            }
            if (hypothesis && !item.children.length) result = invalid('indent');
            if (selected.condition && !item.children.length && item === items.at(-1) && next && !isCase(next)) result = invalid('indent');
            if (result.kind !== 'correct') issue = true;
            const head = emit(item, { ...parsed, ...selected }, base, scope, result);
            lastHeader = entries.at(-1);
            const inner = {
                problemDomain: scope.problemDomain,
                region,
                names: scope.names,
                depth: scope.depth + 1,
                caseLine: item.line,
                condition: selected.condition,
            };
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
            const declaration = domainLine(item, previous, scope, ctx);
            if (declaration) {
                previous = emit(item, declaration.row, previous, scope, declaration.result);
                continue;
            }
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
            if (!previous && row.system?.coordinateDomain) scope = { ...scope, coordinateDomain: row.system.coordinateDomain };
            if (
                !previous &&
                row.set &&
                row.domain &&
                row.main?.type === 'rel' &&
                (orderInput(row.main, ctx.v) || (row.main.op !== '=' && variableSquareRoot(row.main, ctx.v)))
            ) {
                const correction = varyingPower(row.main, ctx.v)
                    ? 'solve.student.powerDomainCorrection'
                    : orderInput(row.main, ctx.v)
                      ? 'solve.student.logDomainCorrection'
                      : 'solve.student.domainCorrection';
                scope = { ...scope, problemDomain: row.domain, correction };
            }
            previous = emit(item, row, previous, scope);
            if (item.children.length) previous = visit(item.children, previous, { ...scope, part: row.part ?? scope.part, depth: scope.depth + 1 });
        }
        return previous;
    }
    const last = visit(items, undefined, { depth: 0 });
    return { entries, last, missing };
}
