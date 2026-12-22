// solve/blocks — preserve physical line numbers while checking indented cases and numbered sections.

import { eachLanguage, inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { coefficientCase, tripleLine } from './triplework.js';
import { cubicLine } from './cubicwork.js';
import { quadraticLine } from './quadraticwork.js';
import { excludedCase, exclusionLine, vietaLine } from './vietawork.js';
import { definitionOf } from './bindings.js';
import { mergeCases, workLine } from './branches.js';
import { texB } from './common.js';
import { equalAtPair } from './pairs.js';
import { completed } from './coach.js';
import { allowedAt } from './systemdomain.js';
import { parse } from '../core/parse.js';
import { compareSystems, systemOf, showPairs } from './systemcheck.js';
import { intervalTex, IntervalSet } from './intervals.js';
import { orderInput, varyingPower } from './logorder.js';
import { variableSquareRoot } from './radicalorder.js';
import { freeVars, rel } from '../core/ast.js';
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
    if (
        base.system?.pairs &&
        row.join === 'and' &&
        row.branches.length === 2 &&
        Object.keys(base.system.pairs[0] ?? {}).length === 3 &&
        row.branches.every((b) => b.node.op === '=' && freeVars(b.node).length === 1)
    ) {
        const matches = base.system.pairs.map((p) => row.branches.map((b) => equalAtPair(b.node, p)));
        if (matches.flat().includes(null)) return unknown();
        const pairs = base.system.pairs.filter((_, i) => matches[i].every(Boolean));
        if (!pairs.length) return { kind: 'incorrect', code: 'empty-case', feedback: msg('solve.student.emptyCase') };
        return { ...row, condition: row.branches[0], conditions: row.branches.map((b) => b.node), system: { pairs, empty: false, nonlinear: true } };
    }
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
    const denominators = guards.every((g) => g.op === '!=');
    if (denominators && guards.some((g) => freeVars(g).length > 1)) {
        // A finite union of lines is determined by its distinct lines.
        // Compare their affine systems, allowing rescaling and reordering.
        const line = (n) => {
            if (n.type !== 'rel' || n.op !== '!=' || freeVars(n).some((v) => !ctx.vars.includes(v))) return null;
            const system = systemOf([rel('=', n.lhs, n.rhs)], ctx.vars);
            return system?.rows?.length === 1 && !system.empty ? system : null;
        };
        try {
            const claims = pieces.map((s) => parse(s, { lang: ctx.lang }));
            const a = guards.map(line),
                b = claims.map(line);
            if ([...a, ...b].some((n) => !n)) return { row: previous, result: unknown() };
            const subset = (left, right) => left.every((r) => right.some((t) => compareSystems(r, t).kind === 'correct'));
            const show = (nodes) => eachLanguage((l) => nodes.map((n) => inLanguage(texB(n), l)).join(',\\quad '));
            return domainVerdict(previous, subset(a, b) && subset(b, a), show(claims), show(guards), true);
        } catch {
            return { row: previous, result: unknown() };
        }
    }
    const claims = pieces.map((s) => studentLine(s, { lang: ctx.lang }));
    const wanted = guards.map((g) => studentLine(g, { lang: ctx.lang }));
    const formula = (rows) => eachLanguage((l) => rows.map((r) => inLanguage(r.formula, l)).join(',\\quad '));
    const variable = (r) => freeVars(r.node)[0];
    if ([...claims, ...wanted].some((r) => !r.set || !r.node || freeVars(r.node).length !== 1 || !ctx.vars.includes(variable(r))))
        return { row: previous, result: unknown() };
    const intersection = (rows, v) => {
        let set = IntervalSet.all();
        for (const r of rows.filter((r) => variable(r) === v)) {
            if (!comparable(set, r.set)) return null;
            set = set.intersect(r.set);
        }
        return set;
    };
    const compared = ctx.vars.map((v) => {
        const a = intersection(wanted, v),
            b = intersection(claims, v);
        return a && b && comparable(a, b) ? a.minus(b).isEmpty() && b.minus(a).isEmpty() : null;
    });
    if (compared.includes(null)) return { row: previous, result: unknown() };
    return domainVerdict(previous, compared.every(Boolean), formula(claims), formula(wanted), denominators);
}
function domainVerdict(previous, ok, formula, expected, denominators) {
    const result = ok
        ? { kind: 'correct', code: 'stated-domain', feedback: msg('solve.student.domainAccepted') }
        : {
              kind: 'incorrect',
              code: 'wrong-domain',
              feedback: msg(denominators ? 'solve.systems.denominatorDomain' : 'solve.systems.logDomain', { expected }),
          };
    return { row: { ...previous, domainClaim: true, formula }, result };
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
    function localNames(previous, scope) {
        if (previous?.cubic)
            return {
                ...scope.names,
                ...previous.cubic.constants,
                ...previous.cubic.assigned,
                ...previous.quadratic?.constants,
                ...previous.quadratic?.assigned,
            };
        const q = previous?.quadratic ?? previous?.depressed;
        if (q) return { ...scope.names, ...q.constants, ...q.assigned };
        const roots = previous?.auxiliary?.assigned;
        return roots ? { ...scope.names, ...roots } : scope.names;
    }
    function read(item, previous, scope) {
        ctx.afterRelation = !!(previous?.set || previous?.arcs || previous?.periodic);
        ctx.periodic = !!(previous?.arcs || previous?.periodic || ctx.range);
        const names = localNames(previous, scope);
        const row = workLine(item.value, names ? { ...ctx, names } : ctx, previous, scope);
        // An explicitly stated domain still applies to intermediate systems.
        // Never silently remove a forbidden pair from a proposed answer.
        if (scope.declaredGuards && row.join === 'and' && row.system?.pairs?.length && !completed(row, ctx.vars)) {
            const pairs = [];
            for (const pair of row.system.pairs) {
                const checks = scope.declaredGuards.map((g) => allowedAt(g, pair));
                if (checks.includes(false)) continue;
                if (checks.includes(null)) return { ...row, ...unknown() };
                pairs.push(pair);
            }
            if (pairs.length !== row.system.pairs.length)
                row.system = { ...row.system, pairs, empty: !pairs.length, nonlinear: true, guards: [...(row.system.guards ?? []), ...scope.declaredGuards] };
        }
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
        if (base.auxiliary?.assigned || base.quadratic || base.cubic || base.depressed)
            scope = {
                ...scope,
                names: {
                    ...scope.names,
                    ...base.auxiliary?.assigned,
                    ...base.depressed?.constants,
                    ...base.depressed?.assigned,
                    ...base.quadratic?.assigned,
                    ...base.cubic?.assigned,
                },
            };
        const headers = [];
        const ends = [];
        let issue = false;
        let lastHeader;
        for (const item of items) {
            const coefficient = coefficientCase(item.value, base, ctx);
            const parsed = coefficient ?? read(item, base, { names: scope.names, selecting: !!base.system?.pairs });
            // A sign case (x<0, x>=0, ...) is a hypothesis, not an answer.
            // Compare every child on this part of the original domain.
            const limit = scope.region ?? scope.problemDomain;
            const hypothesis = scope.problemDomain && parsed.set && !parsed.kind && comparable(parsed.set, limit) && comparable(parsed.set, base.set);
            const region = hypothesis ? limit.intersect(parsed.set) : undefined;
            let selected = hypothesis
                ? { ...restrict(base, region), formula: parsed.formula, written: parsed.node, caseAssumption: true }
                : (coefficient ?? selectCase(base, parsed));
            if (selected.code === 'empty-case' && scope.vietaCases && item.children.length)
                selected = excludedCase(parsed, scope.vietaCases, scope.names) ?? selected;
            let result = selected.kind ? selected : caseStart();
            if (!selected.kind) {
                // A case can narrow the parent, but can never invent solutions.
                const combined = mergeCases([base, selected]);
                const check = compare(base, combined, ctx.v ?? 'x');
                if (check.kind !== 'correct') result = check;
                headers.push(selected);
            }
            if ((hypothesis || (coefficient && !coefficient.kind)) && !item.children.length) result = invalid('indent');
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
                anchors:
                    ctx.vars?.length === 3 && selected.condition
                        ? [...(scope.anchors ?? []), ...(selected.conditions ?? [selected.condition.node])]
                        : scope.anchors,
                declaredGuards: scope.declaredGuards,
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
            if (previous?.exclusion) {
                const fact = exclusionLine(item, previous, ctx);
                previous = emit(item, fact.row, previous, scope, fact.result);
                continue;
            }
            const target = scope.part && previous?.join === 'or' ? previous.branches[scope.part - 1] : previous;
            const declaration = domainLine(item, previous, scope, ctx);
            if (declaration) {
                if (scope.coordinateDomain && declaration.result.kind === 'correct') scope = { ...scope, declaredGuards: scope.coordinateDomain };
                previous = emit(item, declaration.row, previous, scope, declaration.result);
                continue;
            }
            const fact =
                !item.header &&
                ((!scope.part && ctx.vars?.length === 3 ? tripleLine(item.value, previous, ctx, scope.names) : null) ??
                    (!scope.part ? cubicLine(item.value, previous, ctx, scope) : null) ??
                    quadraticLine(item.value, previous, ctx, scope) ??
                    (!scope.part && vietaLine(item.value, previous, ctx, scope.names)));
            if (fact) {
                previous = emit(item, fact.row, previous, scope, fact.result);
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
            if (!previous && row.system?.vietaCases) scope = { ...scope, vietaCases: row.system.vietaCases };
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
