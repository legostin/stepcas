// solve/parameterwork — check coefficient calculations, real root counts and case splits in a parameter problem.

import { freeVars, rel, substitute, sym, num, mul, add, neg, nodeSome, containsVar } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, msg, wordsPattern } from '../i18n/index.js';
import { workLine } from './branches.js';
import { completed } from './coach.js';
import { exactZero, tex, texB } from './common.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { graphProfile } from './graphprofile.js';
import { rootPairStep } from './rootpairwork.js';
import { radicalStep } from './radicalwork.js';
import { graphStep } from './graphwork.js';
import { parameterProfile } from './paramroots.js';
import { comparable, solutions } from './student.js';

const queries = ['no-roots', 'one-root', 'two-roots'];
const namesForCounts = ['none', 'oneRoot', 'twoRoots', 'someRoots', 'infiniteRoots'];
const namedCounts = [...queries, 'has-roots', 'infinite-roots'];
const normalize = (n) => (n === Infinity ? 'infinite-roots' : typeof n === 'number' ? (queries[n] ?? n) : n);
function request(s) {
    if (typeof s !== 'string') return null;
    const t = s.trim().replace(/\.$/, '');
    const marker = /^N(?:\(\s*([a-z])\s*\))?\s*(=|≥|>=|>)\s*(\d+|∞|inf(?:inity)?)$/i.exec(t);
    if (marker) {
        const [, v, op, raw] = marker;
        const n = /^\d+$/.test(raw) ? Number(raw) : Infinity;
        if (op === '=') return { want: normalize(n), v };
        if (n === (op === '>' ? 0 : 1)) return { want: 'has-roots', v };
        return null;
    }
    const digits = new RegExp('^(\\d+)\\s+(?:' + wordsPattern('rootUnit') + ')$', 'i').exec(t);
    if (digits) return { want: normalize(Number(digits[1])) };
    const k = namesForCounts.findIndex((name) => new RegExp('^(?:' + wordsPattern(name) + ')$', 'i').test(t));
    return k < 0 ? null : { want: namedCounts[k] };
}
function countTex(want, x) {
    const value = want === 'infinite-roots' ? '\\infty' : typeof want === 'number' ? want : queries.indexOf(want);
    return 'N_{' + x + '}' + (want === 'has-roots' ? '\\ge 1' : ' = ' + value);
}
function selected(p, want) {
    if (want === 'has-roots') return p.domain.minus(p.count.get('0')?.set ?? IntervalSet.empty());
    const n = want === 'infinite-roots' ? Infinity : typeof want === 'number' ? want : queries.indexOf(want);
    return p.count.get(String(n))?.set ?? IntervalSet.empty();
}
// Merge parameter sets when two counts become the same after the change.
function mappedCounts(profile, map) {
    const count = new Map();
    for (const c of profile.count.values()) {
        const n = map(c.n);
        const set = (count.get(String(n))?.set ?? IntervalSet.empty()).union(c.set);
        count.set(String(n), { n, set });
    }
    return { domain: profile.domain, count };
}
const show = (v, set) => (l) => tex(sym(v), l) + ' \\in ' + intervalTex(set, l);
const ok = (code, key, params) => ({ kind: 'correct', code, feedback: msg(`solve.parameter.${key}`, params) });
const fail = (code, key, params, data) => ({ kind: 'incorrect', code, feedback: msg(`solve.parameter.${key}`, params), ...data });
const unsupported = () => ({ kind: 'unsupported', code: 'parameter', feedback: msg('solve.parameter.unsupported') });
const invalid = () => ({ kind: 'invalid', code: 'parameter-input', feedback: msg('solve.parameter.input') });
function problemError(item, result) {
    const row = { line: item.line, ...result };
    return { entries: [{ row, result }], last: row, complete: false };
}
function parseError(e) {
    return e instanceof MathError ? { kind: 'invalid', code: e.code, feedback: e.msg, pos: e.pos, len: e.len } : unsupported();
}
function sameSet(a, b) {
    return a.minus(b).isEmpty() && b.minus(a).isEmpty();
}

// A statement about x in a singleton case must preserve all the roots at
// that parameter. This includes contradictions and identities such as 0=0.
function localEquation(value, p, at, x, a, lang) {
    const row = workLine(value, { v: x, lang, afterRelation: true, names: { [a]: at } });
    if (row.kind) return { row, result: row };
    const equation = p.node ?? rel('=', add(mul(p.A, sym(x), sym(x)), mul(p.B, sym(x)), p.C), num(0));
    let roots = solutions(substitute(equation, { [a]: at }), x);
    if (roots && p.graph) roots = roots.intersect(p.graph.domain.union(p.graph.fixed));
    if (!row.set || !roots || !comparable(row.set, roots)) return { row, result: unsupported() };
    const lost = roots.minus(row.set),
        added = row.set.minus(roots);
    const result = sameSet(row.set, roots)
        ? ok('parameter-equation', 'equation', { a, at: texB(at) })
        : fail('parameter-roots', 'roots', { a, at: texB(at), expected: show(x, roots) }, { lost, added });
    return { row, result };
}

// Compare the *roots*, even after a degree change. For two distinct
// roots compare their sum and product. For a singleton compare -C/B
// or -B/(2A), according to the degree at that parameter.
function rewrite(node, p, x, a, scope) {
    const q = parameterProfile(node, x, a, true);
    if (!q || !comparable(scope, q.domain)) return null;
    if (!scope.minus(q.domain).isEmpty()) return false;
    for (const n of [0, 1, 2, Infinity]) {
        const lhs = selected(p, n).intersect(scope),
            rhs = selected(q, n).intersect(scope);
        if (!comparable(lhs, rhs)) return null;
        if (!sameSet(lhs, rhs)) return false;
    }
    function equalOn(set, u, v) {
        if (set.isEmpty()) return true;
        const d = add(mul(u[0], v[1]), neg(mul(v[0], u[1])));
        if (exactZero(d) === true) return true;
        const zeros = solutions(rel('=', d, num(0)), a);
        return zeros && comparable(set, zeros) ? set.minus(zeros).isEmpty() : null;
    }
    const two = selected(p, 2).intersect(scope);
    const tests = [equalOn(two, [p.B, p.A], [q.B, q.A]), equalOn(two, [p.C, p.A], [q.C, q.A])];
    const single = selected(p, 1).intersect(scope);
    const forms = (r) => [
        [r.regular, [r.B, mul(num(2), r.A)]],
        [r.special, [r.C, r.B]],
    ];
    for (const [s, u] of forms(p)) for (const [t, v] of forms(q)) tests.push(equalOn(single.intersect(s).intersect(t), u, v));
    if (tests.includes(false)) return false;
    return tests.includes(null) ? null : q;
}

// Commas or semicolons between named coefficients mean that every
// equality is asserted. A decimal comma stays inside its own expression.
function coefficients(raw, scope, names, a, lang) {
    const parts = raw.split(/[,;](?=\s*[ABCDSP]\s*=)/);
    const rows = [];
    const keys = [];
    for (const value of parts) {
        const key = /^\s*([ABCDSP])(?:\s*\/\s*\d+)?\s*=(?!=)/.exec(value)?.[1];
        if (!key || !Object.hasOwn(names, key)) return null;
        const row = workLine(value, { v: a, lang, afterRelation: true, names });
        if (row.kind) return { row, result: row };
        if (row.join || !row.set || !comparable(scope, row.set)) return null;
        const bad = scope.minus(row.set);
        // D=0 can be the criterion for one root, in contrast to D=B²-4AC.
        if (!bad.isEmpty() && parts.length === 1 && /^[ABCDSP]\s*=\s*[+−-]?0$/.test(raw)) return null;
        if (!bad.isEmpty())
            return {
                row,
                result: fail(key === 'D' ? 'wrong-discriminant' : 'wrong-coefficient', 'wrongCoefficient', {
                    key,
                    expected: texB(names[key]),
                    where: show(a, bad),
                }),
            };
        rows.push(row.written ?? row.node);
        keys.push(key);
    }
    const formula = eachLanguage((l) => rows.map((r) => tex(r, l)).join(',\\quad '));
    return { row: { formula }, result: ok('parameter-coefficient', 'coefficient', { key: keys.join(', ') }), discriminant: keys.includes('D') };
}

function checkWork(items, node, query, profile, lang) {
    const { v: x, param: a, want } = query;
    const target = selected(profile, want);
    const rhs = profile.graph?.radical?.rhs;
    const signSet = rhs && !containsVar(rhs, x) ? solutions(rel('>=', rhs, num(0)), a) : null;
    const start = items[0];
    const first = {
        node,
        parameter: query,
        explanation: msg('solve.parameter.start', { a, x }),
        line: start.line,
        depth: 0,
        formula: eachLanguage((l) => tex(node, l) + '\\quad ' + countTex(want, x)),
    };
    const entries = [{ row: first }];
    let complete = false,
        missing;
    let hint = msg(
        profile.graph?.radical?.dual
            ? 'solve.parameter.dualHint'
            : profile.graph?.radical
              ? 'solve.parameter.radicalHint'
              : profile.graph
                ? 'solve.parameter.graphHint'
                : profile.method === 'linear'
                  ? 'solve.parameter.linearHint'
                  : !profile.special.isEmpty()
                    ? 'solve.parameter.specialHint'
                    : 'solve.parameter.discriminantHint',
        { x, a },
    );
    const finishHint = msg('solve.parameter.finishHint', { a });
    function visit(group, scope, parent, depth, p, state = { scope: IntervalSet.all() }) {
        if (p.graph?.radical?.guard?.isAll() || (signSet && scope.minus(signSet).isEmpty())) state.guarded = true;
        if (p.graph?.radical?.dual?.vieta) state.names ??= p.graph.radical.dual.vieta;
        let previous = parent,
            covered = IntervalSet.empty(),
            subcases = IntervalSet.empty(),
            lastSubcase,
            lastHeader;
        for (const item of group) {
            const necessary = state.necessary;
            state.necessary = null;
            const { value, line, header } = item;
            const raw = typeof value === 'string' ? value.trim() : '';
            let row = {},
                result,
                inner,
                branch;
            const names = p.graph ? (state.names ?? {}) : { A: p.A, B: p.B, C: p.C, D: p.D };
            const singleton = scope.isFinite() && scope.parts.length === 1;
            const count = request(raw);
            complete = false;
            try {
                if (item.section !== null || (count && state.branch)) result = invalid();
                else if (count) {
                    const variable = count.v ?? x;
                    const part = state.preimage;
                    const n = part && variable === x ? part.roots.parts.length : 1;
                    // A quadratic substitution has two signs except at the
                    // vertex. At most one t has one preimage, hence ceil(N/2).
                    const counted =
                        part || state.fixedRoot
                            ? { domain: scope, count: new Map([[String(n), { n, set: scope }]]) }
                            : state.remaining
                              ? mappedCounts(profile, (n) => n - state.remaining)
                              : state.change?.pair && variable === state.change.t
                                ? mappedCounts(profile, (n) => Math.ceil(n / 2))
                                : profile;
                    row.formula = countTex(count.want, variable);
                    const wrong = scope.minus(selected(counted, count.want));
                    if ((count.v && count.v !== x && count.v !== state.change?.t) || header) result = invalid();
                    else if (wrong.isEmpty()) result = ok('parameter-count', 'count');
                    else {
                        const actual = [...counted.count.values()].find(({ set }) => !set.intersect(wrong).isEmpty());
                        result = fail(
                            'wrong-root-count',
                            state.change?.pair
                                ? 'wrongPairCount'
                                : profile.graph?.radical?.dual
                                  ? 'wrongDualCount'
                                  : profile.graph?.radical
                                    ? 'wrongRadicalCount'
                                    : profile.graph
                                      ? 'wrongIntersections'
                                      : 'wrongCount',
                            {
                                where: part
                                    ? show(state.change.t, part.selected)
                                    : state.fixedRoot
                                      ? show(x, state.fixedRoot)
                                      : show(a, actual.set.intersect(wrong)),
                                actual: countTex(normalize(actual.n), variable),
                                x,
                                t: state.change?.t,
                            },
                        );
                    }
                    hint = finishHint;
                } else {
                    const hasX =
                        typeof value === 'string'
                            ? raw.replace(/\\?(?:infty|infinity|inf|in|cup|emptyset|varnothing|mathbb|sqrt|root|and|or|abs)/g, '').includes(x)
                            : containsVar(value, x);
                    const constantEq = singleton && /^[\s\d+*/().,^-]+=[\s\d+*/().,^-]+$/.test(raw);
                    const radical = p.graph?.radical?.dual
                        ? rootPairStep(item, p, query, lang, state, scope, hasX, target, item === group.at(-1))
                        : p.graph?.radical && radicalStep(item, p, query, lang, state, scope, hasX);
                    const graph = radical || (p.graph && graphStep(item, p, query, lang, state, hasX, singleton));
                    const assignment = !graph && !header && /^[ABCDSP]/.test(raw) && coefficients(raw, scope, names, a, lang);
                    if (graph) {
                        ({ row, result, branch } = graph);
                        hint = msg(
                            result.code.startsWith('dual-')
                                ? 'solve.parameter.dualHint'
                                : result.code.startsWith('radical-')
                                  ? 'solve.parameter.filterHint'
                                  : result.code === 'graph-function'
                                    ? 'solve.parameter.deriveHint'
                                    : result.code === 'graph-query'
                                      ? 'solve.parameter.slopeHint'
                                      : 'solve.parameter.levelHint',
                            { x, a },
                        );
                    } else if (assignment) {
                        ({ row, result } = assignment);
                        hint = p.graph?.radical
                            ? msg('solve.parameter.filterHint', { x, a })
                            : assignment.discriminant
                              ? msg('solve.parameter.signHint', { goal: countTex(want, x) })
                              : msg('solve.parameter.discriminantHint', { x });
                    } else if (!header && singleton && (hasX || constantEq)) {
                        ({ row, result } = localEquation(value, p, scope.pointList[0].node, x, a, lang));
                        hint = msg('solve.parameter.countHint', { x });
                    } else if (!header && hasX && !p.graph) {
                        const rewritten = typeof value === 'string' ? parse(value, { lang }) : value;
                        row = { node: rewritten, formula: texB(rewritten) };
                        const q = rewrite(rewritten, p, x, a, scope);
                        if (q === null) result = unsupported();
                        else if (!q) result = fail('parameter-rewrite', 'rewriteError');
                        else {
                            p = q;
                            result = ok('parameter-rewrite', 'rewrite');
                        }
                    } else {
                        // Keep A, B, C and D as written for display. All comparisons use
                        // their expanded expressions in the original parameter.
                        row = workLine(value, { v: a, lang, afterRelation: true, names });
                        const checksSign = !header && row.set && signSet && comparable(row.set, signSet) && sameSet(row.set, signSet);
                        if (checksSign) state.guarded = true;
                        const formula = /^([ABCDSP])(?:\s*\/\s*\d+)?\s*=(?!=)/.exec(raw);
                        if (row.kind) result = row;
                        else if (!row.set || !comparable(scope, row.set) || !comparable(target, row.set)) result = unsupported();
                        else if (header) {
                            inner = scope.intersect(row.set);
                            if (!item.children.length) result = { kind: 'invalid', code: 'indent', feedback: msg('solve.student.indent') };
                            else if (inner.isEmpty()) result = fail('parameter-empty-case', 'empty');
                            else {
                                covered = covered.union(inner);
                                result = ok('case-start', 'case', { where: show(a, inner) });
                            }
                        } else if (checksSign && (state.pending || item !== group.at(-1)) && !sameSet(target.intersect(scope), row.set.intersect(scope))) {
                            result = ok(state.pending ? 'verified' : 'radical-guard', 'guarded', { rhs: texB(rhs) });
                            state.pending = false;
                        } else if (formula && row.join === 'or') {
                            result = invalid();
                        } else {
                            const expected = target.intersect(scope);
                            const candidate = depth ? row.set.intersect(scope) : row.set;
                            const lost = expected.minus(candidate),
                                added = candidate.minus(expected);
                            if (!lost.isEmpty() || !added.isEmpty()) {
                                const exception = lost.union(added).intersect(profile.special);
                                const outside = added.minus(profile.domain);
                                const details = { lost, added };
                                if (
                                    p.graph?.radical &&
                                    !expected.isEmpty() &&
                                    lost.isEmpty() &&
                                    ((row.node?.type === 'rel' && /^(?:D|P|S)\s*(?:>|>=|≥)\s*0$/.test(raw) && Object.hasOwn(names, raw[0])) ||
                                        (necessary && comparable(candidate, necessary) && sameSet(candidate, necessary)))
                                ) {
                                    state.necessary = candidate;
                                    result = ok('radical-necessary', 'necessary', { where: show(a, added) });
                                } else if (!outside.isEmpty()) result = fail('parameter-domain', 'outside', { where: show(a, outside) }, details);
                                else if (!exception.isEmpty() && profile.method === 'quadratic')
                                    result = fail('parameter-exception', 'exception', { where: show(a, exception), x }, details);
                                else if (added.isEmpty()) result = fail('lost-parameters', 'lost', { where: show(a, lost) }, details);
                                else if (lost.isEmpty()) result = fail('extra-parameters', 'extra', { where: show(a, added) }, details);
                                else result = fail('parameters-changed', 'changed', { lost: show(a, lost), added: show(a, added) }, details);
                            } else {
                                const shorthand = (row.branches ?? [row]).some((b) => {
                                    const n = b.written ?? b.node;
                                    return n && nodeSome(n, (term) => term.type === 'sym' && Object.hasOwn(names, term.name));
                                });
                                complete = depth === 0 && !shorthand && completed(row) === true;
                                result = ok(state.pending && checksSign ? 'verified' : 'parameter-set', complete ? 'finished' : 'condition');
                                if (checksSign) state.pending = false;
                            }
                            hint = finishHint;
                        }
                    }
                }
            } catch (e) {
                result = parseError(e);
            }
            if (state.finalReview !== undefined) {
                row.signReview = state.finalReview;
                delete state.finalReview;
            }
            const current = { ...row, line, header, depth, caseLine: depth ? parent.line : undefined };
            const entry = { row: current, from: header ? parent : previous, result };
            entries.push(entry);
            previous = current;
            if (header) {
                if (branch?.preimage) {
                    subcases = subcases.union(branch.preimage.selected);
                    lastSubcase = { entry, possible: branch.preimage.possible, t: branch.change.t };
                }
                if (!branch && result.kind === 'correct') lastHeader = entry;
                if (item.children.length)
                    previous = visit(
                        item.children,
                        inner ?? scope,
                        current,
                        depth + 1,
                        p,
                        branch ?? {
                            scope: state.remaining ? state.scope : IntervalSet.all(),
                            remaining: state.remaining,
                            guarded: state.guarded,
                            aliases: state.aliases,
                            dualKnown: state.dualKnown && new Set(state.dualKnown),
                            savedFixed: state.savedFixed,
                            names: state.names,
                            change: state.change ? { ...state.change, state: { scope: IntervalSet.all() } } : undefined,
                            inT: state.inT,
                        },
                    );
                hint = finishHint;
            }
        }
        if (lastSubcase) {
            const { entry, possible, t } = lastSubcase;
            const lost = possible.minus(subcases);
            if (!lost.isEmpty()) {
                missing ??= entry.row.line;
                entry.result = { kind: 'conditional', code: 'missing-cases', lost, feedback: msg('solve.parameter.missing', { where: show(t, lost) }) };
            }
        }
        if (lastHeader) {
            const lost = target.intersect(scope).minus(covered);
            if (!lost.isEmpty()) {
                missing ??= lastHeader.row.line;
                lastHeader.result = { kind: 'conditional', code: 'missing-cases', lost, feedback: msg('solve.parameter.missing', { where: show(a, lost) }) };
            }
        }
        return previous;
    }
    const last = visit(items.slice(1), profile.domain, first, 0, profile);
    return { entries, last, complete, missing, hint, a };
}

export function parameterWork(items, opts) {
    const start = items[0];
    if (!start) return null;
    let task = start.value;
    const split = typeof task === 'string' ? task.lastIndexOf(';') : -1;
    const marker = split < 0 ? null : request(task.slice(split + 1));
    if (!marker && opts.want === undefined) return null;
    if (marker) task = task.slice(0, split).trimEnd();
    const want = marker?.want ?? normalize(opts.want);
    const x = marker?.v ?? opts.v ?? 'x';
    if (
        start.header ||
        (marker && opts.want !== undefined && want !== normalize(opts.want)) ||
        (marker?.v && opts.v && marker.v !== opts.v) ||
        !(namedCounts.includes(want) || (Number.isSafeInteger(want) && want >= 0))
    )
        return problemError(start, invalid());
    try {
        const node = typeof task === 'string' ? parse(task, { lang: opts.lang }) : task;
        const a = opts.param ?? freeVars(node).find((v) => v !== x);
        if (!/^[a-z]$/.test(x) || !a || !/^[a-z]$/.test(a)) return problemError(start, unsupported());
        const useGraph = items.some((item) => typeof item.value === 'string' && /^\s*(?:[fg]\s*['′’]?|max|min)\s*\(/.test(item.value));
        const profile = useGraph ? (graphProfile(node, x, a) ?? parameterProfile(node, x, a)) : (parameterProfile(node, x, a) ?? graphProfile(node, x, a));
        if (!profile) return problemError(start, unsupported());
        return checkWork(items, node, { task, v: x, param: a, want }, profile, opts.lang);
    } catch (e) {
        return problemError(start, parseError(e));
    }
}
