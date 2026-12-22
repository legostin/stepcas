// solve/reciprocal — a*x^4 + b*x^3 + c*x^2 + k*b*x + a*k^2.
// Dividing by x² and using t=x+k/x leaves two quadratic calculations.
// This also covers Laurent forms and negative k.
import { add, div, mul, neg, num, pow, rel, sym, substitute, nodeSize, numValue } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { expd, N0, N1, simpOr, sq, tex, texB } from './common.js';
import { mkRoot, rootsTex } from './roots.js';
import { radicalSign } from './surd.js';

const delta = (a, b) => add(a, neg(b));
const polynomial = (a, b, c, x) => add(mul(a, pow(x, 2)), mul(b, x), c);
const aligned = (lines) => '\\begin{aligned}&' + lines.join(' \\\\ &') + '\\end{aligned}';

// Require an exact sign before dividing or taking a square root.
// In particular a tiny nonzero D is not a repeated root.
export function realQuadratic(a, b, c) {
    if (!radicalSign(a)) return null;
    const D = expd(delta(pow(b, 2), mul(4, a, c)));
    if (!D) return null;
    const sign = radicalSign(D);
    if (sign === null) return null;
    const roots = sign < 0 ? [] : sign === 0 ? [simpOr(div(neg(b), mul(2, a)))] : [-1, 1].map((s) => simpOr(div(add(neg(b), mul(s, sq(D))), mul(2, a))));
    if (roots.some((x) => radicalSign(polynomial(a, b, c, x)) !== 0)) return null;
    return { D, sign, roots };
}

function solveQuadratic(a, b, c, x) {
    const q = realQuadratic(a, b, c);
    if (!q) return null;
    const { D, sign } = q;
    const roots = q.roots.map((r) => mkRoot(r, { mult: sign === 0 ? 2 : 1 }));
    const equation = rel('=', simpOr(polynomial(a, b, c, x)), N0);
    const explanation = sign < 0 ? 'solve.quadraticWork.negative' : sign ? 'solve.quadraticWork.positive' : 'solve.quadraticWork.double';
    return {
        roots,
        steps: [
            step({
                title: msg('solve.polynomial.solve', { eqTex: texB(equation) }),
                rule: 'reciprocal-quadratic',
                data: { equation, D, sign },
                text: msg(explanation),
                tex: eachLanguage((l) => {
                    const d = tex(delta(pow(b, 2), mul(4, a, c)), l);
                    const lines = ['D = ' + d + ' = ' + tex(D, l) + (sign === 0 ? '' : sign < 0 ? ' < 0' : ' > 0')];
                    if (sign > 0)
                        lines.push(tex(x, l) + ' = \\frac{' + tex(simpOr(neg(b)), l) + '\\pm\\sqrt{' + tex(D, l) + '}}{' + tex(simpOr(mul(2, a)), l) + '}');
                    lines.push(rootsTex(roots, x.name, l));
                    return aligned(lines);
                }),
            }),
        ],
    };
}

function result(roots, steps, pole, lead) {
    if (roots.some((r) => !Number.isFinite(r.approx))) return null;
    roots.sort((a, b) => a.approx - b.approx);
    for (const [i, r] of roots.entries()) {
        if (!radicalSign(r.node)) return null;
        if (i && radicalSign(delta(r.node, roots[i - 1].node)) !== 1) return null;
    }
    return { roots, cplx: [], steps, pole, lead, numeric: false };
}

// An input with powers -1 through 1 is a single inverse-substitution
// equation. x=0 is a pole, not a root of the cleared equation.
function inverse(terms, v) {
    const x = sym(v);
    const a = terms.get(1),
        b = terms.get(0) ?? N0,
        c = terms.get(-1);
    const q = solveQuadratic(a, b, c, x);
    if (!q) return null;
    const steps = [
        step({
            title: msg('solve.reciprocal.clear', { x: texB(x) }),
            rule: 'reciprocal-pole',
            tex: eachLanguage((l) => tex(rel('!=', x, N0), l) + ',\\qquad ' + tex(rel('=', simpOr(polynomial(a, b, c, x)), N0), l)),
        }),
        ...q.steps,
    ];
    return result(q.roots, steps, 1, radicalSign(a));
}

function substitution(terms, lo, v) {
    const [e, d, c, b, a] = Array.from({ length: 5 }, (_, i) => terms.get(lo + i) ?? N0);
    if (!radicalSign(b) || !radicalSign(a) || !radicalSign(d)) return null;
    const k = simpOr(div(d, b));
    if (!radicalSign(k) || radicalSign(delta(e, mul(a, pow(k, 2)))) !== 0) return null;
    const x = sym(v),
        t = sym(v === 't' ? 'u' : 't');
    const coordinate = simpOr(add(x, div(k, x)));
    return { x, t, coordinate, k, change: rel('=', t, coordinate), a, b, c, e };
}
export function reciprocalHint(n, v) {
    if (!v || nodeSize(n) > 192) return null;
    try {
        const terms = collectTerms(n, v);
        if (!terms?.has(4) || [...terms.keys()].some((i) => i < 0 || i > 4 || !Number.isInteger(i))) return null;
        const change = substitution(terms, 0, v)?.change;
        return change ? msg('solve.reciprocal.hint', { change: texB(change), x: texB(sym(v)) }) : null;
    } catch {
        return null;
    }
}

export function reciprocalTerms(terms, ctx) {
    if (!terms || ctx.domain === 'complex' || !terms.size) return null;
    const degrees = [...terms.keys()];
    const lo = Math.min(...degrees),
        hi = Math.max(...degrees);
    if (!((lo === 0 && hi === 4) || (lo === -2 && hi === 2) || (lo === -1 && hi === 1))) return null;
    if (degrees.some((i) => !Number.isInteger(i)) || [...terms.values()].some((n) => radicalSign(n) === null)) return null;
    if (lo === -1) return inverse(terms, ctx.v);
    const plan = substitution(terms, lo, ctx.v);
    if (!plan) return null;
    const { x, t, k, a, b, c, e, change, coordinate } = plan;
    const constant = expd(delta(c, mul(2, a, k)));
    if (!constant) return null;
    const reduced = solveQuadratic(a, b, constant, t);
    if (!reduced) return null;
    const steps = [
        step({
            title: msg(lo ? 'solve.reciprocal.group' : 'solve.reciprocal.divide', { x: texB(x) }),
            text: msg(lo ? 'solve.reciprocal.pole' : 'solve.reciprocal.nonzero', { x: texB(x), c: texB(e) }),
            rule: 'reciprocal-coordinate',
            data: { change, k, pole: -lo },
            tex: eachLanguage((l) => {
                const rest = add(pow(x, 2), div(simpOr(pow(k, 2)), pow(x, 2)));
                const grouped = simpOr(add(mul(a, rest), mul(b, coordinate), c));
                return aligned([tex(rel('=', grouped, N0), l), tex(change, l) + ',\\qquad ' + tex(rel('=', rest, simpOr(delta(pow(t, 2), mul(2, k)))), l)]);
            }),
        }),
        ...reduced.steps,
    ];
    const roots = [];
    for (const candidate of reduced.roots) {
        const u = candidate.node;
        const q = solveQuadratic(N1, simpOr(neg(u)), k, x);
        if (!q) return null;
        const eq = rel('=', simpOr(polynomial(N1, neg(u), k, x)), N0);
        steps.push(
            step({
                title: msg('solve.reciprocal.back', { value: texB(rel('=', t, u)) }),
                tex: eachLanguage((l) => tex(substitute(change, { [t.name]: u }), l) + '\\quad\\Longleftrightarrow\\quad ' + tex(eq, l)),
                rule: 'reciprocal-back',
                data: { value: u, equation: eq },
                sub: q.steps,
            }),
        );
        for (const r of q.roots) roots.push({ ...r, mult: r.mult * candidate.mult });
    }
    return result(roots, steps, -lo, radicalSign(a));
}

export function reciprocalPolynomial(P, ctx) {
    if (P.degree !== 4 || P.coeff(3).isZero() || P.coeff(1).isZero()) return null;
    const k = P.coeff(1).div(P.coeff(3));
    if (!P.coeff(0).eq(P.lead.mul(k.mul(k)))) return null;
    // Retain the established school derivation for the ordinary palindrome.
    if (k.isOne() && ctx.v !== 't') return null;
    return reciprocalTerms(new Map(P.c.map((q, i) => [i, num(q)])), ctx);
}

export function reciprocalExpression(E, ctx) {
    if (nodeSize(E) > 192) return null;
    try {
        const terms = collectTerms(E, ctx.v);
        if (!terms || [...terms.values()].every((n) => numValue(n))) return null;
        return reciprocalTerms(terms, ctx);
    } catch {
        return null;
    }
}
