// solve/arcs — periodic intervals, represented once on [0, period) in units of π.
import { add, div, mul, sym } from '../core/ast.js';
import { toText } from '../core/print.js';
import { Q, bigGcd, bigLcm } from '../core/rational.js';
import { eachLanguage, notation } from '../i18n/index.js';
import { PI, approxOf, simpOr, tex } from './common.js';
import { endOf, IntervalSet } from './intervals.js';
import { phaseOf, piNode, progression } from './periods.js';
import { compareTurns, minusTurn, plusTurn, symbolicTurn } from './turns.js';

const zero = Q.ZERO;
const turn = (p) => IntervalSet.interval(zero, p, true, false);
// Internal coordinates are measured in turns of π. Keep symbolic offsets
// separate from the rational .q field and convert to radians only on output.
const coordinates = new WeakMap();
function coordinate(t) {
    if (!symbolicTurn(t)) return endOf(t);
    if (!coordinates.has(t)) {
        const node = div(piNode(t), PI);
        coordinates.set(t, Object.freeze({ turn: t, node, x: approxOf(node), q: null }));
    }
    return coordinates.get(t);
}
export const offset = (e) => e.turn ?? e.q;
const part = (lo, hi, loC, hiC) => ({ lo: coordinate(lo), hi: coordinate(hi), loC, hiC });
export const constantArcs = (all) => ({ period: Q.ONE, set: all ? turn(Q.ONE) : IntervalSet.empty() });
export const fullArcs = (a) => a.set.equals(turn(a.period));

// Each band repeats indefinitely. Fold across the seam without losing
// a closed right endpoint that lands exactly on the next cycle's zero.
export function arcs(period, bands) {
    if (!period.isPos()) return null;
    const parts = [];
    for (const { lo, hi, loC, hiC } of bands) {
        const width = minusTurn(hi, lo);
        if (width.isNeg()) return null;
        const size = compareTurns(width, period);
        if (size > 0 || (size === 0 && (loC || hiC))) return { period, set: turn(period) };
        const a = progression(lo, period).base,
            b = plusTurn(a, width);
        if (compareTurns(b, period) < 0) parts.push(part(a, b, loC, hiC));
        else {
            parts.push(part(a, period, loC, false));
            parts.push(part(zero, b.sub(period), true, hiC));
        }
    }
    return { period, set: new IntervalSet(parts) };
}

// Lift two rational periods to the least common one before taking unions,
// intersections or differences. Bound both the expansion and the product.
function expand(a, period) {
    const n = period.div(a.period);
    if (!n.isInt() || n.mul(a.set.parts.length).gt(1024)) return null;
    if (!a.set.parts.length) return a.set;
    const out = [];
    for (let i = 0; i < Number(n.n); i++) {
        const delta = a.period.mul(i);
        for (const p of a.set.parts) out.push(part(offset(p.lo).add(delta), offset(p.hi).add(delta), p.loC, p.hiC));
    }
    return new IntervalSet(out);
}

function parallel(a, b) {
    if (!a || !b) return null;
    const period = new Q(bigLcm(a.period.n, b.period.n), bigGcd(a.period.d, b.period.d));
    const left = expand(a, period),
        right = expand(b, period);
    if (!left || !right || left.parts.length * right.parts.length > 65536) return null;
    return { period, left, right };
}

export function combineArcs(rows, join) {
    let a = rows[0];
    for (const b of rows.slice(1)) {
        if (!a || !b) return null;
        if (a.set.isEmpty() || fullArcs(b)) {
            a = join === 'and' ? a : b;
            continue;
        }
        if (b.set.isEmpty() || fullArcs(a)) {
            a = join === 'and' ? b : a;
            continue;
        }
        const shared = parallel(a, b);
        if (!shared) return null;
        const { period, left, right } = shared;
        a = { period, set: join === 'or' ? left.union(right) : left.intersect(right) };
    }
    return a;
}

export function arcDifference(a, b) {
    if (!a || !b) return null;
    if (a.set.isEmpty() || fullArcs(a)) a = { period: b.period, set: a.set.isEmpty() ? IntervalSet.empty() : turn(b.period) };
    if (b.set.isEmpty() || fullArcs(b)) b = { period: a.period, set: b.set.isEmpty() ? IntervalSet.empty() : turn(a.period) };
    const shared = parallel(a, b);
    if (!shared) return null;
    const { period, left, right } = shared;
    return { lost: { period, set: left.minus(right) }, added: { period, set: right.minus(left) } };
}

export function asArcs(row) {
    if (row.arcs) return row.arcs;
    if (row.periodic?.length)
        return combineArcs(
            row.periodic.map((f) => arcs(f.period, [{ lo: f.base, hi: f.base, loC: true, hiC: true }])),
            'or',
        );
    if (row.periodic || row.set?.isEmpty()) return constantArcs(false);
    if (row.set?.isAll()) return constantArcs(true);
    return null;
}

// A shorter period is allowed only after exact comparison over the original one.
export function reduceArcs(a) {
    const { period, set } = a;
    if (!set.parts.length || fullArcs(a) || set.parts.length > 64) return a;
    for (let parts = set.parts.length; parts >= 2; parts--) {
        const p = period.div(parts);
        const unit = { period: p, set: set.intersect(turn(p)) };
        if (expand(unit, period)?.equals(set)) return unit;
    }
    return a;
}

export function radians(set) {
    return new IntervalSet(set.parts.map((p) => part(piNode(offset(p.lo)), piNode(offset(p.hi)), p.loC, p.hiC)));
}

export function selectArcs(a, range) {
    const bound = range.parts[0];
    if (range.parts.length !== 1 || !bound.lo || !bound.hi) return null;
    const l = phaseOf(bound.lo.node),
        h = phaseOf(bound.hi.node);
    if (!l || !h) return null;
    if (fullArcs(a)) return range;
    const out = [];
    let budget = 400;
    for (const p of a.set.parts) {
        const start = minusTurn(l, offset(p.hi)).div(a.period).ceil(),
            end = minusTurn(h, offset(p.lo)).div(a.period).floor();
        if (end.sub(start).ge(budget)) return null;
        for (let i = start.n; i <= end.n; i++) {
            const delta = a.period.mul(i);
            out.push(part(offset(p.lo).add(delta), offset(p.hi).add(delta), p.loC, p.hiC));
            budget--;
        }
    }
    const slice = new IntervalSet(out).intersect(new IntervalSet([part(l, h, bound.loC, bound.hiC)]));
    return radians(slice);
}

// Join across zero for the usual compact answer, e.g. -pi/2 < x < pi/2 modulo 2pi.
export function bandsOf(a) {
    const bands = a.set.parts.map((p) => ({ lo: offset(p.lo), hi: offset(p.hi), loC: p.loC, hiC: p.hiC }));
    if (bands.length > 1 && bands[0].lo.isZero() && bands[0].loC && bands.at(-1).hi.eq(a.period)) {
        const last = bands.pop();
        bands[0].lo = last.lo.sub(a.period);
        bands[0].loC = last.loC;
    }
    return bands;
}

export function arcAnswer(a, v, index = v === 'k' ? 'n' : 'k') {
    const bands = bandsOf(a);
    const shift = mul(piNode(a.period), sym(index));
    function render(l, math) {
        if (!bands.length) return math ? '\\varnothing' : '∅';
        if (fullArcs(a)) return math ? tex(sym(v), l) + ' \\in \\mathbb{R}' : 'ℝ';
        const end = (q) => {
            const node = simpOr(add(piNode(q), shift));
            return math ? tex(node, l) : toText(node, { lang: l });
        };
        const sep = math ? notation(l).intervalTex : notation(l).listText;
        const content = bands
            .map(({ lo, hi, loC, hiC }) => {
                if (compareTurns(lo, hi) === 0) return math ? '\\{' + end(lo) + '\\}' : '{' + end(lo) + '}';
                return (loC ? '[' : '(') + end(lo) + sep + end(hi) + (hiC ? ']' : ')');
            })
            .join(math ? ' \\cup ' : ' ∪ ');
        return math ? tex(sym(v), l) + ' \\in ' + content + ',\\quad ' + index + '\\in\\mathbb{Z}' : v + ' ∈ ' + content + ', ' + index + ' ∈ Z';
    }
    return { tex: eachLanguage((l) => render(l, true)), text: eachLanguage((l) => render(l, false)) };
}
