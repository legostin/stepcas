// solve/periods — Real arithmetic progressions in units of π. Periods
// stay rational even when an offset contains an inverse function.
import { add, isConst, mul, numValue, sym } from '../core/ast.js';
import { bigGcd, bigLcm, Q } from '../core/rational.js';
import { simpOr, tex } from './common.js';
import { compareTurns, inRadians, inverseTurn, minusTurn, plusTurn, symbolicTurn, turnNode } from './turns.js';

const zero = Q.ZERO,
    one = Q.ONE;
const scalar = (q) => [q, zero, zero, zero];

// Coefficients of 1, pi, v, pi*v. Reject products outside this space
// before simplification, including variable denominators and v^2.
export function linearPi(n, v, offsets = false) {
    const q = numValue(n);
    if (q) return scalar(q);
    if (offsets && n.type === 'fn' && n.args.length === 1) {
        const t = inverseTurn(n.name, n.args[0]);
        return t && [zero, t, zero, zero];
    }
    if (isConst(n) && n.name === 'pi') return [zero, one, zero, zero];
    if (n.type === 'sym' && n.name === v && !isConst(n)) return [zero, zero, one, zero];
    if (n.type === 'neg') return linearPi(n.arg, v, offsets)?.map((c) => c.neg());
    if (n.type === 'div') {
        const d = numValue(n.den);
        if (!d || d.isZero()) return null;
        return linearPi(n.num, v, offsets)?.map((c) => c.div(d));
    }
    if (n.type !== 'add' && n.type !== 'mul') return null;
    const sum = n.type === 'add';
    let out = scalar(sum ? zero : one);
    for (const term of n.args) {
        const next = linearPi(term, v, offsets);
        if (!next) return null;
        if (sum) out = out.map((a, i) => plusTurn(a, next[i]));
        else {
            const result = scalar(zero);
            for (let i = 0; i < 4; i++)
                for (let j = 0; j < 4; j++) {
                    if (out[i].isZero() || next[j].isZero()) continue;
                    if (i & j) return null;
                    if ((i | j) === 3 && (symbolicTurn(out[i]) || symbolicTurn(next[j]))) return null;
                    const product = symbolicTurn(next[j]) ? next[j].mul(out[i]) : out[i].mul(next[j]);
                    result[i | j] = plusTurn(result[i | j], product);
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

// Permit rational radian offsets and inverse functions in an answer.
// Keep the polynomial half-angle route strictly in rational multiples of π.
export function indexedOffset(n, v) {
    const c = linearPi(n, v, true);
    if (!c || !c[2].isZero()) return null;
    return { base: plusTurn(c[1], inRadians(c[0])), period: c[3] };
}
export function phaseOf(n) {
    const offset = indexedOffset(n, null);
    return offset?.period.isZero() ? offset.base : null;
}
export function shiftedAngle(n, v) {
    const c = linearPi(n, v, true);
    if (!c || c[2].isZero() || !c[3].isZero()) return null;
    return { s: plusTurn(c[1], inRadians(c[0])), k: c[2] };
}
export const piNode = turnNode;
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
    if (!left || !right) return null;
    // Distinct keys may still coincide through an unrecognised identity.
    // Require certified separation before diagnosing a missing family.
    const keys = new Map([...left, ...right]);
    if ([...keys.values()].some((f) => symbolicTurn(f.base))) {
        const bases = [...keys.values()].map((f) => f.base).sort(compareTurns);
        for (let i = 1; i < bases.length; i++) if (compareTurns(bases[i - 1], bases[i]) >= 0) return null;
    }
    return { left, right };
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

// A strict rational multiple of π, including zero.
export function piCoefficient(node) {
    const c = linearPi(node, null);
    return c && c[0].isZero() && c[2].isZero() && c[3].isZero() ? c[1] : null;
}

export function selectPeriods(series, part) {
    if (!part?.lo || !part?.hi) return null;
    const left = phaseOf(part.lo.node),
        right = phaseOf(part.hi.node);
    if (!left || !right) return null;
    const points = new Map();
    let budget = 400;
    for (const f of series) {
        if (!f.period.isPos()) return null;
        const lower = minusTurn(left, f.base).div(f.period),
            upper = minusTurn(right, f.base).div(f.period);
        const lo = part.loC ? lower.ceil() : lower.floor().add(1);
        const hi = part.hiC ? upper.floor() : upper.ceil().sub(1);
        if (hi.sub(lo).ge(budget)) return null;
        for (let i = lo.n; i <= hi.n; i++) {
            const value = f.base.add(f.period.mul(i));
            points.set(value.toString(), value);
            budget--;
        }
    }
    return [...points.values()].sort(compareTurns).map(piNode);
}
