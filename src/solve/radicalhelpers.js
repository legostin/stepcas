// solve/radicalhelpers — Shared exact comparisons for the algebraic steps of radical parameter problems.
import { add, div, mul, neg, nodeSome, num, numValue } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { msg } from '../i18n/index.js';
import { N0, expd, simpOr } from './common.js';
import { intervalTex } from './intervals.js';

export const verdict = (row, kind, code, key, params, extra) => ({ row, result: { kind, code, feedback: msg(`solve.parameter.${key}`, params), ...extra } });
export const pass = (row, code, key, params) => verdict(row, 'correct', code, key, params);
export const fail = (row, code, key, params, extra) => verdict(row, 'incorrect', code, key, params, extra);
export const unknown = (row) => verdict(row, 'unsupported', 'radical-work', 'radicalUnknown');
export const difference = (n) => add(n.lhs, neg(n.rhs));
export const show = (v, set) => (l) => v + ' \\in ' + intervalTex(set, l);
export const same = (a, b) => a.minus(b).isEmpty() && b.minus(a).isEmpty();
export const has = (raw, v) => v && raw.replace(/\\?(?:infty|infinity|inf|in|cup|emptyset|varnothing|mathbb|sqrt|root|and|or|abs)/g, '').includes(v);
export const polynomial = (n) =>
    !nodeSome(
        n,
        (t) =>
            t.type === 'fn' || (t.type === 'div' && !numValue(t.den)?.sign()) || (t.type === 'pow' && (!numValue(t.exp)?.isInt() || numValue(t.exp).isNeg())),
    );

// Match the polynomial identity coefficient by coefficient. A nonconstant
// multiplier might vanish on a whole parameter case.
export function multiple(left, right, x, a, positive = false) {
    if (!polynomial(left) || !polynomial(right)) return null;
    const lhs = collectTerms(left, x),
        rhs = collectTerms(right, x);
    if (!lhs || !rhs) return null;
    if (lhs.size !== rhs.size) return false;
    let factor;
    for (const [degree, part] of rhs) {
        if (!lhs.has(degree)) return false;
        const p = Poly.fromNode(lhs.get(degree), a),
            q = Poly.fromNode(part, a);
        if (!p || !q || q.isZero()) return null;
        factor ??= p.lead.div(q.lead);
        if (!factor.sign() || (positive && factor.isNeg()) || !p.equals(q.scale(factor))) return false;
    }
    return true;
}

export function signTest(n, expr, x, a) {
    if (n.type !== 'rel' || !['>=', '<='].includes(n.op)) return false;
    return multiple(n.op === '>=' ? difference(n) : neg(difference(n)), expr, x, a, true);
}

// A, B, C and D refer to the student's last polynomial, including its
// scale. S and P are used for the sum and product of two substitution roots.
export function namesFor(node, x, substitution) {
    const terms = collectTerms(node, x);
    if (!terms || [...terms.keys()].some((i) => i < 0 || i > 2)) return {};
    const [A, B, C] = [2, 1, 0].map((i) => terms.get(i) ?? N0);
    if (!numValue(A)?.sign()) return { B, C };
    const D = expd(add(mul(B, B), neg(mul(num(4), A, C))));
    const names = { A, B, C, D };
    if (substitution) Object.assign(names, { S: simpOr(div(neg(B), A)), P: simpOr(div(C, A)) });
    return names;
}
