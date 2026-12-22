// problems/parameter — equations with a parameter (ЕГЭ №18): for which values of a does the equation have two roots, one root, …
//
//   solveWithParameter("x^2 - 2a x + 4 = 0", {param: 'a', want: 'two-roots'}) → {set, steps, answer, method}
//   want: 'two-roots' | 'one-root' | 'has-roots' | 'no-roots' | 'infinite-roots' | a number (exactly that many roots)
//
// A quadratic in x with coefficients depending on a goes the school way: the leading coefficient is zero (the
// equation is linear), otherwise the discriminant decides. Anything linear in a goes the graphical way: a = g(x),
// study g (domain, derivative, corners, limits at the ends) and count where the line y = a meets the graph.
// problems/ is the top layer of composite school tasks: it may use solve/ and calculus/ together.
import { MathError } from '../core/rational.js';
import { num, sym, add, mul, div, neg, pow, rel, containsVar, substitute, freeVars } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { toTex } from '../core/print.js';
import { step } from '../core/steps.js';
import { limit } from '../calculus/limit/index.js';
import { solveEquation, solveInequality, IntervalSet, intervalTex, domainSet, parameterProfile, graphProfile } from '../solve/index.js';
import { trySimplify, approx } from '../core/safe.js';
import { derivativeOf } from '../calculus/derivative/index.js';
import { msg, eachLanguage, DEFAULT_LANGUAGE, MACHINE } from '../i18n/index.js';

const N0 = num(0);
const tex = (n, l = DEFAULT_LANGUAGE) => toTex(n, { lang: l });
const exactRoots = (r) => r && (r.kind === 'none' || (r.kind === 'roots' && !r.families?.length && !r.roots.some((z) => z.approxOnly)));
const rootNodes = (r) => (r.kind === 'none' ? [] : r.roots.map((z) => z.node));

// what is asked, as a count of roots and the phrase (problems.parameter.want.*)
const WANT = {
    'two-roots': { n: 2, phrase: msg('problems.parameter.want.two_roots') },
    'one-root': { n: 1, phrase: msg('problems.parameter.want.one_root') },
    'no-roots': { n: 0, phrase: msg('problems.parameter.want.no_roots') },
    'infinite-roots': { n: Infinity, phrase: msg('problems.parameter.want.infinite_roots') },
    'has-roots': { min: 1, phrase: msg('problems.parameter.want.has_roots') },
};
function wantOf(w) {
    if (w === Infinity) return WANT['infinite-roots'];
    if (typeof w === 'number') return { n: w, phrase: msg('problems.parameter.want.exactly', { n: w }) };
    return WANT[w] ?? WANT['has-roots'];
}
const fits = (want, count) => (want.min !== undefined ? count >= want.min : count === want.n);

/* ------------------------------------------------------------------ the quadratic way */

// Keep the question about the number of roots separate from the calculation of each case.
function polynomial(node, x, a) {
    const p = parameterProfile(node, x, a);
    if (!p) return null;
    const { A, B, C, D, domain, regular, special, count } = p;
    const steps = [];
    const where = (set, l) => tex(sym(a), l) + ' \\in ' + intervalTex(set, l);
    if (!domain.isAll()) steps.push(step({ title: msg('problems.parameter.domain'), rule: 'parameter-domain', tex: eachLanguage((l) => where(domain, l)) }));
    const quadratic = p.method === 'quadratic';
    steps.push(
        step({
            title: msg('problems.parameter.coefficients', { x }),
            rule: 'parameter-coefficients',
            tex: eachLanguage((l) => (quadratic ? ['A', 'B', 'C'] : ['B', 'C']).map((k) => k + ' = ' + tex(p[k], l)).join(',\\quad ')),
            data: { A, B, C },
        }),
    );
    if (!special.isEmpty()) {
        const sub = [];
        const exceptions = quadratic ? special : special.minus(count.get('1')?.set ?? IntervalSet.empty());
        if (exceptions.isFinite()) {
            for (const { node: a0 } of exceptions.pointList) {
                const b = trySimplify(substitute(B, { [a]: a0 })),
                    c = trySimplify(substitute(C, { [a]: a0 }));
                const { n } = [...count.values()].find(({ set }) => !set.intersect(IntervalSet.point(a0)).isEmpty());
                const lhs = trySimplify(add(mul(b, sym(x)), c));
                const solution = n === 1 ? trySimplify(div(neg(c), b)) : null;
                sub.push(
                    step({
                        rule: 'parameter-exception',
                        title: msg('problems.parameter.formula', { a, a0: (l) => tex(a0, l) }),
                        tex: eachLanguage(
                            (l) => tex(lhs, l) + ' = 0' + (solution ? '\\quad\\Rightarrow\\quad ' + tex(sym(x), l) + ' = ' + tex(solution, l) : ''),
                        ),
                        text:
                            n === 1
                                ? msg('problems.parameter.one_root')
                                : n === 0
                                  ? msg('problems.parameter.no_roots')
                                  : msg('problems.parameter.every', { x }),
                        data: { value: a0, roots: n },
                    }),
                );
            }
        }
        steps.push(
            step({
                title: msg(quadratic ? 'problems.parameter.leading_coefficient_is_zero' : 'problems.parameter.linear'),
                rule: 'parameter-special',
                tex: eachLanguage(
                    (l) =>
                        (quadratic ? 'A = 0 \\quad\\Longleftrightarrow\\quad ' + where(special, l) + '\\quad\\Rightarrow\\quad ' : '') +
                        tex(trySimplify(add(mul(B, sym(x)), C)), l) +
                        ' = 0',
                ),
                text: msg('problems.parameter.then_equation_is_linear', { x }),
                sub,
            }),
        );
    }
    if (!regular.isEmpty()) {
        steps.push(
            step({
                title: special.isEmpty()
                    ? msg('problems.parameter.quadratic_equation')
                    : msg('problems.parameter.for_quadratic_equation', { A: (l) => tex(A, l) }),
                rule: 'parameter-discriminant',
                tex: eachLanguage((l) => {
                    const calculation = toTex(add(pow(B, num(2)), neg(mul(num(4), A, C))), { lang: l, mulDot: true });
                    return 'D = B^2 - 4AC = ' + (calculation === tex(D, l) ? '' : calculation + ' = ') + tex(D, l);
                }),
                data: { D },
                text: msg('problems.parameter.two_roots_for_one_for_none'),
            }),
        );
        for (const [rule, sign, n] of [
            ['positive', '>', 2],
            ['zero', '=', 1],
            ['negative', '<', 0],
        ]) {
            const set = (count.get(String(n))?.set ?? IntervalSet.empty()).intersect(regular);
            // A derivation for the raw inequality precedes the restriction to A != 0.
            const sub = [];
            if (sign === '>' && containsVar(D, a)) {
                const pos = solveInequality(rel('>', D, N0), a, { steps: true });
                if (pos.set && !pos.approx && pos.set.intersect(regular).minus(set).isEmpty() && set.minus(pos.set).isEmpty())
                    sub.push(...pos.steps.slice(0, -1));
            }
            steps.push(
                step({
                    title: '$D ' + sign + ' 0$',
                    rule: 'discriminant-' + rule,
                    tex: eachLanguage((l) => (special.isEmpty() ? '' : 'A \\ne 0,\\quad ') + 'D ' + sign + ' 0\\quad\\Longrightarrow\\quad ' + where(set, l)),
                    sub,
                }),
            );
        }
    }
    return { ...p, steps };
}

/* ------------------------------------------------------------------ the graphical way */

function exactGraph(node, x, a) {
    const result = graphProfile(node, x, a);
    if (!result) return null;
    const { expr, domain, fixed, patches, signs, points, pieces, corners, radical } = result.graph;
    const where = (set, l) => x + ' \\in ' + intervalTex(set, l);
    const steps = [
        step({
            rule: 'parameter-function',
            title: msg('problems.parameter.express_parameter'),
            tex: eachLanguage((l) => a + ' = f(' + x + ') = ' + tex(expr, l) + (domain.isAll() ? '' : ',\\quad ' + where(domain, l))),
            text: msg('problems.parameter.horizontal', { x, a }),
            data: { domain, expr },
        }),
    ];
    if (radical?.dual) {
        const d = radical.dual;
        steps.unshift(
            step({
                rule: 'parameter-two-domain',
                data: { domain, left: d.p, right: d.q },
                title: msg('problems.parameter.dualDomain'),
                tex: eachLanguage((l) => tex(d.p, l) + '\\ge 0,\\quad ' + tex(d.q, l) + '\\ge 0\\quad\\Longleftrightarrow\\quad ' + where(domain, l)),
                text: domain.isEmpty() ? undefined : msg('problems.parameter.dualEnds'),
            }),
        );
        if (!domain.isEmpty()) {
            const sub = [
                {
                    rule: 'parameter-first-square',
                    title: msg('problems.parameter.firstSquare'),
                    tex: eachLanguage((l) => tex(d.once, l) + ',\\quad ' + tex(d.sign1, l) + '\\ge 0'),
                    text: msg(d.same ? 'problems.parameter.sameSign' : 'problems.parameter.oppositeSign'),
                },
                {
                    rule: 'parameter-second-square',
                    title: msg('problems.parameter.secondSquare'),
                    tex: eachLanguage((l) => tex(d.twice, l) + ',\\quad ' + tex(d.sign2, l) + '\\ge 0'),
                    text: msg('problems.parameter.productSign'),
                },
            ];
            if (d.vieta) {
                const [u, v] = ['u', 'v', 't', 'w'].filter((n) => n !== x && n !== a);
                sub.push(
                    {
                        rule: 'parameter-two-terms',
                        title: msg('problems.parameter.nameTerms'),
                        tex: eachLanguage((l) => u + '=' + tex(d.terms[0], l) + '\\ge 0,\\quad ' + v + '=' + tex(d.terms[1], l) + '\\ge 0'),
                        text: msg('problems.parameter.termSum', { u, v, level: (l) => tex(d.sign1, l), sum: (l) => tex(d.sum, l) }),
                    },
                    {
                        rule: 'parameter-two-vieta',
                        title: msg('problems.parameter.dualVieta'),
                        tex: eachLanguage((l) =>
                            Object.entries(d.vieta)
                                .map(([k, v]) => k + ' = ' + tex(v, l))
                                .join(',\\quad '),
                        ),
                        text: msg('problems.parameter.swapTerms'),
                    },
                );
            }
            steps.splice(
                1,
                0,
                step({
                    rule: 'parameter-two-squares',
                    data: { once: d.once, twice: d.twice, sign1: d.sign1, sign2: d.sign2 },
                    title: msg('problems.parameter.dualSquares'),
                    tex: eachLanguage((l) => tex(d.sign1, l) + '\\ge 0,\\quad ' + tex(d.sign2, l) + '\\ge 0'),
                    sub,
                }),
            );
        }
    } else if (radical) {
        const { root, radicand, rhs, squared, change, guard, skip } = radical;
        const sub = [];
        if (change?.pair) {
            const {
                name: t,
                formula,
                pair: { range, back, vertex },
            } = change;
            sub.push(
                step({
                    rule: 'parameter-quadratic-change',
                    title: msg('problems.parameter.quadraticChange', { t }),
                    tex: eachLanguage(
                        (l) => t + ' = ' + tex(rhs, l) + ',\\quad ' + t + '\\in ' + intervalTex(range, l) + ',\\quad ' + a + ' = ' + tex(formula, l),
                    ),
                    data: change,
                }),
                step({
                    rule: 'parameter-preimages',
                    title: msg('problems.parameter.preimages', { x }),
                    tex: eachLanguage((l) => tex(back, l)),
                    text: msg(range.contains(vertex) ? 'problems.parameter.pairVertex' : 'problems.parameter.twoSigns', {
                        x,
                        t,
                        vertex: (l) => tex(vertex, l),
                    }),
                }),
            );
        } else if (change)
            sub.push(
                step({
                    rule: 'parameter-radical-substitution',
                    title: msg('problems.parameter.change', { t: change.name }),
                    tex: eachLanguage(
                        (l) =>
                            change.name +
                            ' = ' +
                            tex(guard ? rhs : root, l) +
                            ' \\ge 0,\\quad ' +
                            x +
                            ' = ' +
                            tex(change.inverse, l) +
                            ',\\quad ' +
                            a +
                            ' = ' +
                            tex(change.formula, l),
                    ),
                    text: msg('problems.parameter.bijection', { x, t: change.name }),
                    data: change,
                }),
            );
        if (change && !change.pair) {
            const { name: t, formula } = change;
            const quadratic = parameterProfile(rel('=', formula, sym(a)), t, a);
            if (quadratic?.method === 'quadratic') {
                const { A, B, C, D } = quadratic;
                const S = trySimplify(div(neg(B), A)),
                    P = trySimplify(div(C, A));
                sub.push(
                    step({
                        rule: 'parameter-vieta',
                        title: msg('problems.parameter.vieta', { t }),
                        tex: eachLanguage((l) => 'D = ' + tex(D, l) + ',\\quad S = ' + tex(S, l) + ',\\quad P = ' + tex(P, l)),
                        text: msg('problems.parameter.twoPositive'),
                        data: { D, S, P },
                    }),
                    step({
                        rule: 'parameter-one-admissible',
                        title: msg('problems.parameter.oneAdmissible'),
                        tex: '(D=0\\land S\\ge 0)\\quad\\lor\\quad P<0\\quad\\lor\\quad(P=0\\land S<0)',
                        text: msg('problems.parameter.onePositive'),
                    }),
                );
            } else if (quadratic?.method === 'linear') {
                const value = trySimplify(div(neg(quadratic.C), quadratic.B));
                sub.push(
                    step({
                        rule: 'parameter-linear-substitution',
                        title: msg('problems.parameter.nonnegative', { t }),
                        tex: eachLanguage((l) => t + ' = ' + tex(value, l) + ' \\ge 0'),
                    }),
                );
            }
        }
        steps.unshift(
            guard
                ? step({
                      rule: 'parameter-guard',
                      title: msg('problems.parameter.guardDomain'),
                      tex: eachLanguage((l) => tex(rhs, l) + '\\ge 0 \\quad\\Longleftrightarrow\\quad ' + where(guard, l)),
                      text: msg('problems.parameter.guardReason'),
                      data: { guard, rhs, radicand },
                  })
                : step({
                      rule: 'parameter-radical',
                      title: msg('problems.parameter.radicand'),
                      tex: eachLanguage((l) => tex(radicand, l) + '\\ge 0 \\quad\\Longleftrightarrow\\quad ' + where(domain, l)),
                      text: msg('problems.parameter.endpoints'),
                      data: { domain, radicand },
                  }),
            step({
                rule: 'parameter-square',
                title: msg('problems.parameter.guard'),
                tex: eachLanguage(
                    (l) =>
                        tex(root, l) +
                        ' = ' +
                        tex(rhs, l) +
                        ' \\quad\\Longleftrightarrow\\quad \\begin{cases}' +
                        tex(squared, l) +
                        '\\\\' +
                        tex(rhs, l) +
                        '\\ge 0\\end{cases}',
                ),
                text: msg('problems.parameter.positiveSide'),
                data: { squared, rhs },
                sub,
            }),
        );
        if ((guard ?? domain).isEmpty()) return { ...result, steps: steps.slice(0, 1) };
        if (guard && !skip.isEmpty()) {
            const { coefficient, numerator } = radical;
            const excluded = skip.minus(fixed);
            steps.splice(
                2,
                0,
                step({
                    rule: 'parameter-before-division',
                    title: msg('problems.parameter.beforeDivision', { a }),
                    tex: eachLanguage(
                        (l) =>
                            tex(mul(sym(a), coefficient), l) +
                            ' = ' +
                            tex(numerator, l) +
                            ',\\quad ' +
                            tex(coefficient, l) +
                            ' = 0 \\Longleftrightarrow ' +
                            where(skip, l),
                    ),
                    text: msg('problems.parameter.checkZeros', { a }),
                    sub: excluded.isEmpty()
                        ? []
                        : [
                              {
                                  rule: 'parameter-excluded',
                                  title: msg('problems.parameter.excluded_points'),
                                  tex: eachLanguage((l) => where(excluded, l)),
                                  text: msg('problems.parameter.excludedReason'),
                              },
                          ],
                    data: { coefficient, numerator, skip, excluded, fixed },
                }),
            );
        }
        if (domain.isEmpty()) steps.pop();
    }
    if (!fixed.isEmpty())
        steps.push(
            step({
                rule: 'parameter-fixed',
                title: msg('problems.parameter.fixed', { a }),
                tex: eachLanguage((l) => where(fixed, l)),
                text: msg('problems.parameter.always', { x, a }),
                data: { fixed },
            }),
        );
    if (!radical?.inside.isEmpty())
        steps.push(
            step({
                rule: 'parameter-derivative',
                title: msg('problems.parameter.derivative'),
                tex: eachLanguage((l) =>
                    patches
                        .map((p) => "f'(" + x + ') = ' + tex(p.derivative, l) + (patches.length === 1 ? '' : ',\\quad ' + where(p.domain, l)))
                        .join('\\qquad '),
                ),
                sub: [
                    ['positive', '>'],
                    ['negative', '<'],
                    ['zero', '='],
                ]
                    .filter(([key]) => !signs[key].isEmpty())
                    .map(([key, op]) => ({
                        rule: 'parameter-slope',
                        title: msg(`problems.parameter.${key}`),
                        tex: eachLanguage((l) => "f'(" + x + ') ' + op + ' 0 \\quad\\Longleftrightarrow\\quad ' + where(signs[key], l)),
                    })),
                text: radical?.dual
                    ? msg('problems.parameter.dualSlope')
                    : radical?.guard
                      ? msg('problems.parameter.innerSlope', { x })
                      : radical
                        ? msg('problems.parameter.slopeRule', { radicand: (l) => tex(radical.radicand, l) })
                        : undefined,
                data: { ...signs, corners },
            }),
        );
    if (radical?.dual && !radical.inside.isEmpty()) {
        const d = radical.dual;
        steps.at(-1).sub.unshift(
            step({
                rule: 'parameter-compare',
                title: msg('problems.parameter.compareSlope'),
                tex: eachLanguage((l) => '2\\sqrt{' + tex(d.p, l) + '}\\sqrt{' + tex(d.q, l) + "}\\,f'(" + x + ') = ' + tex(d.slope, l)),
            }),
        );
        for (const side of [-1, 1]) {
            if (!domain.parts.some((part) => !(side < 0 ? part.lo : part.hi))) continue;
            const height = patches[0].limit(side);
            if (height)
                steps.push(
                    step({
                        rule: 'parameter-two-limit',
                        title: msg('problems.parameter.dualLimit'),
                        tex: eachLanguage((l) => '\\lim_{' + x + '\\to ' + (side < 0 ? '-' : '+') + '\\infty} f(' + x + ') = ' + tex(height, l)),
                        text: msg('problems.parameter.rationalize'),
                    }),
                );
        }
    }
    if (points.length)
        steps.push(
            step({
                rule: 'parameter-heights',
                title: msg('problems.parameter.heights'),
                tex: eachLanguage((l) => points.map((p) => 'f(' + tex(p.at, l) + ') = ' + tex(p.value, l)).join(',\\quad ')),
                text: msg('problems.parameter.tangency'),
                sub: points.map((p) => ({
                    rule: 'parameter-point',
                    title: msg(
                        radical?.ends.contains(p.at)
                            ? 'problems.parameter.zeroRadicand'
                            : p.extremum === 'max'
                              ? 'problems.parameter.maximum'
                              : p.extremum === 'min'
                                ? 'problems.parameter.minimum'
                                : 'problems.parameter.join',
                    ),
                    tex: eachLanguage((l) => 'f(' + tex(p.at, l) + ') = ' + tex(p.value, l)),
                    text: corners.contains(p.at) ? msg('problems.parameter.corner') : undefined,
                })),
                data: { points },
            }),
        );
    if (pieces.length)
        steps.push(
            step({
                rule: 'parameter-images',
                title: msg('problems.parameter.images'),
                text: msg('problems.parameter.intersections', { a }),
                sub: pieces.map((p) => ({
                    rule: 'parameter-image',
                    title: msg(p.flat ? 'problems.parameter.flat' : p.slope > 0 ? 'problems.parameter.increasing' : 'problems.parameter.decreasing'),
                    tex: eachLanguage((l) => where(p.region, l) + '\\quad\\Longrightarrow\\quad f(' + x + ') \\in ' + intervalTex(p.image, l)),
                    data: p,
                })),
            }),
        );
    return { ...result, steps };
}

function graphical(node, x, a) {
    // A cancellation can remove a restriction on the original parameter or variable.
    if (!domainSet(node, a)?.isAll()) return null;
    const E = trySimplify(add(node.lhs, neg(node.rhs)));
    const Qn = derivativeOf(E, a);
    if (containsVar(Qn, a)) return null; // not linear in a
    const P = trySimplify(substitute(E, { [a]: N0 }));
    const g = trySimplify(neg(div(P, Qn)));
    const Dom = domainSet(node, x);
    if (!Dom) return null;
    // points where Q = 0: roots for every a when P = 0 there too, otherwise never
    const qz = containsVar(Qn, x) ? solveEquation(rel('=', Qn, N0), x, { steps: false }) : { kind: 'none', roots: [] };
    if (!exactRoots(qz)) return null;
    let always = 0;
    const holes = [];
    for (const z of rootNodes(qz)) {
        if (!Dom.contains(z)) continue;
        if (Math.abs(approx(substitute(P, { [x]: z }))) < 1e-12) always += 1;
        holes.push(z);
    }
    const G = Dom.minus(IntervalSet.points(holes));
    const gDom = domainSet(g, x);
    const D = gDom ? G.intersect(gDom) : G;
    // breakpoints: critical points, corners, ends of the domain
    const g1 = derivativeOf(g, x);
    const crit = solveEquation(rel('=', g1, N0), x, { steps: false });
    if (!(exactRoots(crit) || crit.kind === 'unsupported' || crit.kind === 'all')) return null;
    const pts = [];
    const push = (n) => {
        const v = approx(n);
        if (Number.isFinite(v) && !pts.some((p) => Math.abs(p.x - v) < 1e-12)) pts.push({ node: trySimplify(n), x: v });
    };
    if (exactRoots(crit))
        rootNodes(crit)
            .filter((z) => D.contains(z))
            .forEach(push);
    // corners: zeros of |u| arguments
    const corners = [];
    const walk = (n) => {
        if (n.type === 'fn' && n.name === 'abs' && containsVar(n.args[0], x)) corners.push(n.args[0]);
        for (const k of Object.values(n)) {
            if (k && typeof k === 'object' && k.type) walk(k);
            if (Array.isArray(k)) k.forEach((c) => c && c.type && walk(c));
        }
    };
    walk(g);
    for (const u of corners) {
        const r = solveEquation(rel('=', u, N0), x, { steps: false });
        if (!exactRoots(r)) return null;
        rootNodes(r)
            .filter((z) => D.contains(z))
            .forEach(push);
    }
    for (const p of D.parts) {
        if (p.lo) push(p.lo.node);
        if (p.hi) push(p.hi.node);
    }
    holes.forEach(push);
    pts.sort((u, v) => u.x - v.x);
    // pieces between neighbouring breakpoints that lie in the domain
    const pieces = [];
    const lim = (b, side) => {
        let r;
        try {
            r = limit(g, x, b, { side });
        } catch {
            r = null;
        }
        if (!r) return null;
        if (r.value === 'inf') return { inf: 1 };
        if (r.value === '-inf') return { inf: -1 };
        if (r.value && typeof r.value === 'object') return { node: trySimplify(r.value), x: approx(r.value) };
        return null;
    };
    for (let i = 0; i <= pts.length; i++) {
        const lo = i > 0 ? pts[i - 1] : null;
        const hi = i < pts.length ? pts[i] : null;
        const xs = (
            lo && hi
                ? [1, 2, 3, 4, 5, 6, 7].map((j) => lo.x + ((hi.x - lo.x) * j) / 8)
                : hi
                  ? [0.5, 1, 2, 5, 20, 100].map((t) => hi.x - t)
                  : lo
                    ? [0.5, 1, 2, 5, 20, 100].map((t) => lo.x + t)
                    : [-50, -5, -1, 0.3, 1, 5, 50]
        ).sort((u, v) => u - v);
        const inside = xs.map((t) => D.contains(t));
        if (inside.every((z) => !z)) continue;
        if (!inside.every(Boolean)) return null;
        const ys = xs.map((t) => approx(g, { [x]: t }));
        if (!ys.every(Number.isFinite)) return null;
        const diffs = ys.slice(1).map((y, j) => y - ys[j]);
        const up = diffs.every((z) => z > 0);
        const down = diffs.every((z) => z < 0);
        if (!up && !down) {
            if (diffs.every((z) => Math.abs(z) < 1e-12)) return null; // constant piece: every a of that value
            return null;
        }
        const left = lo ? lim(lo.node, 'right') : lim(mul(num(-1), sym('inf')), 'both');
        const right = hi ? lim(hi.node, 'left') : lim(sym('inf'), 'both');
        if (!left || !right) return null;
        pieces.push({ lo, hi, left, right, up });
    }
    // the value at a breakpoint inside the domain
    const pointVals = pts.filter((p) => D.contains(p.node)).map((p) => ({ ...p, y: trySimplify(substitute(g, { [x]: p.node })) }));
    // levels where the count may change
    const levels = [];
    const addLevel = (n) => {
        const v = approx(n);
        if (Number.isFinite(v) && !levels.some((z) => Math.abs(z.x - v) < 1e-12)) levels.push({ node: n, x: v });
    };
    for (const p of pieces) {
        if (p.left.node) addLevel(p.left.node);
        if (p.right.node) addLevel(p.right.node);
    }
    pointVals.forEach((p) => addLevel(p.y));
    levels.sort((u, v) => u.x - v.x);
    const inOpen = (p, y) => {
        const lv = p.left.inf ? p.left.inf * Infinity : p.left.x;
        const rv = p.right.inf ? p.right.inf * Infinity : p.right.x;
        const lo = Math.min(lv, rv);
        const hi = Math.max(lv, rv);
        return y > lo + 1e-12 && y < hi - 1e-12;
    };
    const countAt = (y) => always + pieces.filter((p) => inOpen(p, y)).length + pointVals.filter((p) => Math.abs(approx(p.y) - y) < 1e-12).length;
    const count = new Map();
    const addPiece = (set, n) => {
        const k = String(n);
        count.set(k, { set: (count.get(k)?.set ?? IntervalSet.empty()).union(set), n });
    };
    for (let i = 0; i <= levels.length; i++) {
        const lo = i > 0 ? levels[i - 1] : null;
        const hi = i < levels.length ? levels[i] : null;
        const y = lo && hi ? (lo.x + hi.x) / 2 : hi ? hi.x - 1 - Math.abs(hi.x) : lo ? lo.x + 1 + Math.abs(lo.x) : 0;
        addPiece(IntervalSet.interval(lo ? lo.node : null, hi ? hi.node : null, false, false), countAt(y));
        if (hi) addPiece(IntervalSet.point(hi.node), countAt(hi.x));
    }
    // steps
    const steps = [];
    steps.push(
        step({
            title: msg('problems.parameter.express_parameter'),
            tex: eachLanguage((l) => `${a} = ${tex(g, l)}`),
            text: msg('problems.parameter.number_of_roots_is_number_of', { a, x }),
        }),
    );
    if (holes.length)
        steps.push(
            step({
                title: msg('problems.parameter.excluded_points'),
                tex: eachLanguage((l) => `${x} \\ne ${holes.map((h) => tex(h, l)).join(',\\ ')}`),
                text: always ? msg('problems.parameter.here_equation_holds_for_every') : msg('problems.parameter.dividing_by_zero_would_happen_here'),
            }),
        );
    const endTex = (e, l) => (e.inf ? (e.inf > 0 ? '+\\infty' : '-\\infty') : tex(e.node, l));
    steps.push(
        step({
            title: msg('problems.parameter.study', { x }),
            tex: eachLanguage((l) =>
                pieces
                    .map(
                        (p) =>
                            `${intervalTex(IntervalSet.interval(p.lo ? p.lo.node : null, p.hi ? p.hi.node : null), l)}\\!:\\ ${p.up ? '\\nearrow' : '\\searrow'}\\ ${endTex(p.left, l)} \\to ${endTex(p.right, l)}`,
                    )
                    .join(';\\quad '),
            ),
            text: msg('problems.parameter.derivative_is_g_is_monotone_on', {
                x,
                g1: (lng) => tex(g1, lng),
                p: (lng) =>
                    pointVals.length
                        ? msg('problems.parameter.values_at_points', {
                              p: (lng) => pointVals.map((p) => `$g(${tex(p.node, lng)}) = ${tex(p.y, lng)}$`).join(', '),
                          }).in(lng)
                        : '',
            }),
        }),
    );
    return { count, steps, method: 'graphical' };
}

/* ------------------------------------------------------------------ entry */

/** For which values of the parameter does the equation have the wanted number of roots? */
export function solveWithParameter(input, opts = {}) {
    const obj = typeof input === 'object' && input !== null && !input.type ? input : null;
    const text = obj ? obj.task : input;
    const a = opts.param ?? obj?.param ?? 'a';
    const x = opts.v ?? obj?.v ?? 'x';
    const want = wantOf(opts.want ?? obj?.want ?? 'has-roots');
    let node;
    try {
        node = typeof text === 'string' ? parse(text) : text;
    } catch (e) {
        if (!(e instanceof MathError)) throw e;
        return { kind: 'unsupported', reason: e.msg, steps: [] };
    }
    if (node.type !== 'rel' || node.op !== '=') return { kind: 'unsupported', reason: msg('problems.parameter.equation_is_needed'), steps: [] };
    const others = freeVars(node).filter((v) => v !== a && v !== x);
    if (others.length) return { kind: 'unsupported', reason: msg('problems.parameter.extra_letters', { p: others.join(', ') }), steps: [] };
    let r;
    try {
        r = polynomial(node, x, a) ?? exactGraph(node, x, a) ?? graphical(node, x, a);
    } catch (e) {
        if (!(e instanceof MathError)) throw e;
        r = null;
    }
    if (!r) return { kind: 'unsupported', reason: msg('problems.parameter.this_parameter_problem_is_not_supported'), steps: [] };
    let set = IntervalSet.empty();
    for (const { set: s, n } of r.count.values()) if (fits(want, n)) set = set.union(s);
    const summary = [...r.count.values()].filter((z) => !z.set.isEmpty()).sort((u, v) => u.n - v.n);
    const steps = [
        step({
            title: msg('problems.parameter.problem'),
            tex: eachLanguage((l) => tex(node, l)),
            text: msg('problems.parameter.for_which_does_equation_have', { a, want: want.phrase }),
        }),
        ...r.steps,
        step({
            title: msg('problems.parameter.number_of_roots_against_parameter'),
            tex: eachLanguage((l) => summary.map((z) => `${a} \\in ${intervalTex(z.set, l)}\\!:\\ ${z.n === Infinity ? '\\infty' : z.n}`).join(';\\quad ')),
        }),
    ];
    const answerTex = eachLanguage((l) => `${a} \\in ${intervalTex(set, l)}`);
    steps.push(step({ title: msg('problems.parameter.answer'), tex: answerTex }));
    steps[steps.length - 1].final = true;
    return {
        kind: 'set',
        set,
        method: r.method,
        rootCounts: summary.map(({ set, n }) => ({ set, count: n })),
        steps,
        answer: { tex: answerTex, text: eachLanguage((l) => set.toText(l)) },
        text: set.toText(MACHINE),
    };
}
