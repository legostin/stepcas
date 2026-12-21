// solve/periods — Real arithmetic progressions in units of pi. All arithmetic, including
// the decision that two offsets agree modulo a period, is rational.
import { add, isConst, mul, num, numValue, sym } from '../core/ast.js';
import { bigGcd, bigLcm, Q } from '../core/rational.js';
import { PI, simpOr, tex } from './common.js';

const zero = Q.ZERO,
    one = Q.ONE;
const scalar = (q) => [q, zero, zero, zero];

// Coefficients of 1, pi, v, pi*v. Reject products outside this space
// before simplification, including variable denominators and v^2.
export function linearPi(n, v) {
    const q = numValue(n);
    if (q) return scalar(q);
    if (isConst(n) && n.name === 'pi') return [zero, one, zero, zero];
    if (n.type === 'sym' && n.name === v && !isConst(n)) return [zero, zero, one, zero];
    if (n.type === 'neg') return linearPi(n.arg, v)?.map((c) => c.neg());
    if (n.type === 'div') {
        const d = numValue(n.den);
        if (!d || d.isZero()) return null;
        return linearPi(n.num, v)?.map((c) => c.div(d));
    }
    if (n.type !== 'add' && n.type !== 'mul') return null;
    const sum = n.type === 'add';
    let out = scalar(sum ? zero : one);
    for (const term of n.args) {
        const next = linearPi(term, v);
        if (!next) return null;
        if (sum) out = out.map((a, i) => a.add(next[i]));
        else {
            const result = scalar(zero);
            for (let i = 0; i < 4; i++)
                for (let j = 0; j < 4; j++) {
                    if (out[i].isZero() || next[j].isZero()) continue;
                    if (i & j) return null;
                    result[i | j] = result[i | j].add(out[i].mul(next[j]));
                }
            out = result;
        }
    }
    return out;
}

export function angle(n, v) {
    const parts = linearPi(n, v);
    if (!parts || !parts[0].isZero() || !parts[3].isZero() || parts[2].isZero()) return null;
    return { s: parts[1], k: parts[2] };
}

export const piNode = (q) => simpOr(mul(num(q), PI));
const residue = (base, p) => base.sub(p.mul(base.div(p).floor()));

export function progression(base, step) {
    const period = step.abs();
    return { base: residue(base, period), period };
}

// Expand each progression just once around the least common period.
// Never infer equality from finitely many sampled parameter values.
function commonCycle(a, b) {
    let p;
    for (const f of [...a, ...b]) {
        p = p ? new Q(bigLcm(p.n, f.period.n), bigGcd(p.d, f.period.d)) : f.period;
    }
    if (!p) p = one;
    let budget = 4096;
    function expand(rows) {
        const points = new Map();
        for (const f of rows) {
            const count = p.div(f.period);
            if (!count.isInt() || count.gt(budget)) return null;
            budget -= Number(count.n);
            for (let k = 0; k < Number(count.n); k++) {
                const base = f.base.add(f.period.mul(k));
                points.set(base.toString(), { base, period: p });
            }
        }
        return points;
    }
    const left = expand(a),
        right = expand(b);
    return left && right ? { left, right } : null;
}

export function comparePeriods(a, b) {
    const cycle = commonCycle(a, b);
    if (!cycle) return null;
    const { left, right } = cycle;
    const difference = (x, y) => [...x].filter(([key]) => !y.has(key)).map(([, f]) => f);
    return { lost: difference(left, right), added: difference(right, left) };
}

export function combinePeriods(parts, join) {
    if (join === 'or') return parts.flat();
    let result = parts[0];
    for (const part of parts.slice(1)) {
        const cycle = commonCycle(result, part);
        if (!cycle) return null;
        result = [...cycle.left].filter(([key]) => cycle.right.has(key)).map(([, f]) => f);
    }
    return result;
}

export function seriesTex(f, v, lang) {
    const index = sym(v === 'n' ? 'k' : 'n');
    const rhs = simpOr(add(piNode(f.base), mul(piNode(f.period), index)));
    return tex(sym(v), lang) + ' = ' + tex(rhs, lang) + ',\\quad ' + index.name + '\\in\\mathbb{Z}';
}

// Endpoints and offsets are exact rational multiples of pi, including 0.
export function piCoefficient(node) {
    const c = linearPi(node, null);
    return c && c[0].isZero() && c[2].isZero() && c[3].isZero() ? c[1] : null;
}

export function selectPeriods(series, part) {
    if (!part?.lo || !part?.hi) return null;
    const left = piCoefficient(part.lo.node),
        right = piCoefficient(part.hi.node);
    if (!left || !right) return null;
    const points = new Map();
    let budget = 400;
    for (const f of series) {
        if (!f.period.isPos()) return null;
        const lower = left.sub(f.base).div(f.period),
            upper = right.sub(f.base).div(f.period);
        const lo = part.loC ? lower.ceil() : lower.floor().add(1);
        const hi = part.hiC ? upper.floor() : upper.ceil().sub(1);
        if (hi.sub(lo).ge(budget)) return null;
        for (let i = lo.n; i <= hi.n; i++) {
            const value = f.base.add(f.period.mul(i));
            points.set(value.toString(), value);
            budget--;
        }
    }
    return [...points.values()].sort((a, b) => a.cmp(b)).map(piNode);
}
