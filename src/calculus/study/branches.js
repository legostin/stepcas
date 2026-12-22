// calculus/study/branches — turn exact sign charts into disjoint open
// branches and individual points. Count a periodic seam only once.
import { substitute } from '../../core/ast.js';
import { IntervalSet, cmpEnd, endOf, countImages, phaseOf } from '../../solve/index.js';
import { quickDerivative, niceForm } from '../derivative/index.js';
import { simp, N0 } from '../display.js';
import { compareHeights } from './order.js';
import { elementary } from './elementary.js';
import { waves } from './waves.js';

const empty = IntervalSet.empty;
const same = (e, t) => e && cmpEnd(e, t) === 0;
const infinity = (sign) => (sign > 0 ? 'inf' : '-inf');

function build(node, v, a) {
    const { domain, values, first, period, window } = a;
    if (!first || !first.zero.isFinite() || first.zero.parts.length > 64) return null;
    // A chart only certifies the domain that it actually covers.
    const xs = [domain, first.positive, first.negative, first.zero];
    if (!first.positive.union(first.negative).union(first.zero).equals(domain)) return null;
    if (period && xs.some((set) => set.parts.some((p) => [p.lo, p.hi].some((t) => !phaseOf(t.node))))) return null;
    const seam = period && endOf(period);
    const cuts = period && domain.contains(N0) ? first.zero.union(IntervalSet.point(0)) : first.zero;
    const points = [],
        pieces = [],
        limits = [],
        poles = [],
        horizontal = [];
    const heights = [];
    // Intervals share endpoints. If exact comparison disagrees with their
    // stored ordering (e.g. two huge values round together), don't join them.
    function certified(value) {
        const e = endOf(value);
        if (!Number.isFinite(e.x) || compareHeights(e.node, N0) === null) return false;
        for (const b of heights) if (compareHeights(e.node, b.node) !== cmpEnd(e, b)) return false;
        heights.push(e);
        return true;
    }
    for (const t of cuts.pointList) {
        const value = a.value?.(t.node) ?? simp(substitute(node, { [v]: t.node }));
        if (!certified(value)) return null;
        points.push({ at: t.node, value, image: IntervalSet.point(value), extremum: null });
    }
    function edge(t, side, slope) {
        const x = t && seam && same(t, seam) ? endOf(0) : t;
        const fixed = x && points.find((p) => same(x, endOf(p.at)));
        if (fixed) return fixed.value;
        const value = a.limit(x, side);
        const at = x ? x.node : infinity(side);
        if (!period) limits.push({ at, side: side < 0 ? 'right' : 'left', value: value ?? infinity(side * slope) });
        if (x && !value) poles.push(x);
        if (!x && value && !horizontal.some((n) => compareHeights(n, value) === 0)) horizontal.push(value);
        return value;
    }
    for (const [set, slope] of [
        [first.positive, 1],
        [first.negative, -1],
    ]) {
        for (const part of set.minus(cuts).parts) {
            const left = edge(part.lo, -1, slope),
                right = edge(part.hi, 1, slope);
            if ((left && !certified(left)) || (right && !certified(right))) return null;
            const image = slope === 1 ? IntervalSet.interval(left, right) : IntervalSet.interval(right, left);
            if (image.isEmpty()) return null;
            pieces.push({ region: new IntervalSet([part]), image, slope, flat: false });
        }
    }
    const start = (p) => p.region.parts[0].lo;
    pieces.sort((p, q) => (!start(p) ? -1 : !start(q) ? 1 : cmpEnd(start(p), start(q))));
    for (const p of points) {
        const t = endOf(p.at);
        const left = seam && same(t, endOf(0)) ? seam : t;
        const before = pieces.find((b) => same(b.region.parts[0].hi, left))?.slope;
        const after = pieces.find((b) => same(start(b), t))?.slope;
        p.extremum = before === 1 && after === -1 ? 'max' : before === -1 && after === 1 ? 'min' : null;
    }
    const count = countImages(0, [...pieces, ...points]);
    const d = quickDerivative(node, v);
    const patches = [{ domain, expr: node, derivative: niceForm(d, v) }];
    const second = a.second ? { signs: a.second, expressions: [niceForm(quickDerivative(d, v), v)] } : null;
    const graph = { expr: node, domain, signs: first, points, pieces, patches, corners: empty(), joins: empty(), analytic: a };
    const gaps = {
        holes: a.holes ?? empty(),
        poles: IntervalSet.points(poles),
        asymptote: horizontal.length === 1 ? horizontal[0] : null,
        ...(period ? { period, window } : { limits, horizontal }),
    };
    return { graph, count, gaps, second, values };
}

export function analyticProfile(node, v) {
    try {
        const a = elementary(node, v) ?? waves(node, v);
        return a ? build(node, v, a) : null;
    } catch (e) {
        if (e.code || e instanceof RangeError) return null;
        throw e;
    }
}
