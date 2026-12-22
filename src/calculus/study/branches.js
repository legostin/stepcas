// calculus/study/branches — turn exact sign charts into disjoint open
// branches and individual points. Count a periodic seam only once.
import { substitute, num, nodeEquals } from '../../core/ast.js';
import { IntervalSet, cmpEnd, endOf, countImages, phaseOf } from '../../solve/index.js';
import { quickDerivative, niceForm } from '../derivative/index.js';
import { simp, N0 } from '../display.js';
import { compareHeights } from './order.js';
import { elementary } from './elementary.js';
import { composition } from './composition.js';
import { mixed } from './mixed.js';
import { waves } from './waves.js';

const empty = IntervalSet.empty;
const same = (e, t) => e && cmpEnd(e, t) === 0;
const infinity = (sign) => (sign > 0 ? 'inf' : '-inf');

// A strictly monotone piece can meet y=0 only once. Its exact
// image decides whether it crosses zero. A candidate can locate a
// crossing only after exact substitution, never by a change of samples.
function signsFromImages(node, v, points, pieces) {
    let positive = empty(),
        negative = empty(),
        zero = empty();
    for (const p of points) {
        const s = compareHeights(p.value, N0);
        const here = IntervalSet.point(p.at);
        if (s === null) return null;
        if (s === 0) zero = zero.union(here);
        else if (s > 0) positive = positive.union(here);
        else negative = negative.union(here);
    }
    for (const { region, image, slope } of pieces) {
        if (!image.contains(N0)) {
            if (image.intersect(IntervalSet.above(0)).isEmpty()) negative = negative.union(region);
            else positive = positive.union(region);
            continue;
        }
        const x = [0, 1, -1].map((k) => num(k)).find((t) => region.contains(t) && compareHeights(simp(substitute(node, { [v]: t })), N0) === 0);
        if (!x) return null;
        zero = zero.union(IntervalSet.point(x));
        positive = positive.union(region.intersect(slope > 0 ? IntervalSet.above(x) : IntervalSet.below(x)));
        negative = negative.union(region.intersect(slope > 0 ? IntervalSet.below(x) : IntervalSet.above(x)));
    }
    return { positive, negative, zero };
}

function build(node, v, a) {
    const { domain, first, period, window, singular = empty() } = a;
    if (!first || !first.zero.isFinite() || first.zero.parts.length > 64) return null;
    // A chart only certifies the domain that it actually covers.
    const xs = [domain, first.positive, first.negative, first.zero];
    const covered = first.positive.union(first.negative).union(first.zero);
    if (
        !singular.isFinite() ||
        !covered.intersect(singular).isEmpty() ||
        !covered.union(singular).minus(domain).isEmpty() ||
        !domain.minus(covered.union(singular)).isEmpty()
    )
        return null;
    if (period && xs.some((set) => set.parts.some((p) => [p.lo, p.hi].some((t) => !phaseOf(t.node))))) return null;
    const seam = period && endOf(period);
    const cuts = period && domain.contains(N0) ? first.zero.union(IntervalSet.point(0)) : first.zero.union(singular);
    const points = [],
        pieces = [],
        limits = [],
        poles = [],
        horizontal = [];
    const heights = [endOf(N0)];
    // Intervals share endpoints. If exact comparison disagrees with their
    // stored ordering (e.g. two huge values round together), don't join them.
    function certified(value) {
        const e = endOf(value);
        if (!Number.isFinite(e.x)) return false;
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
        if (fixed) {
            if (singular.contains(x)) limits.push({ at: x.node, side: side < 0 ? 'right' : 'left', value: fixed.value });
            return fixed.value;
        }
        const value = a.limit(x, side, slope);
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
    const values = a.values ?? signsFromImages(node, v, points, pieces);
    const oblique = (a.oblique ?? []).filter((t, i, items) => !items.slice(0, i).some((p) => nodeEquals(t, p)));
    const jumps = [],
        holes = [];
    for (const t of limits) {
        if (typeof t.at === 'string' || typeof t.value === 'string' || domain.contains(t.at) || t.side !== 'left') continue;
        const other = limits.find((u) => u.side === 'right' && typeof u.at !== 'string' && nodeEquals(u.at, t.at));
        if (!other || typeof other.value === 'string') continue;
        const diff = compareHeights(t.value, other.value);
        if (diff === null) return null;
        (diff === 0 ? holes : jumps).push(t.at);
    }
    const count = countImages(0, [...pieces, ...points]);
    const d = quickDerivative(node, v);
    const patches = [{ domain, expr: node, derivative: a.extended?.slope ?? niceForm(d, v) }];
    const second = a.second ? { signs: a.second, expressions: [a.extended?.curvature ?? niceForm(quickDerivative(d, v), v)] } : null;
    const graph = { expr: node, domain, signs: first, points, pieces, patches, corners: empty(), joins: empty(), analytic: a };
    const gaps = {
        holes: (a.holes ?? empty()).union(IntervalSet.points(holes)),
        poles: IntervalSet.points(poles),
        asymptote: horizontal.length === 1 ? horizontal[0] : oblique.length === 1 ? oblique[0] : null,
        ...(period ? { period, window } : { limits, horizontal, oblique, jumps: IntervalSet.points(jumps) }),
    };
    return { graph, count, gaps, second, values };
}

export function analyticProfile(node, v) {
    try {
        const a = elementary(node, v) ?? mixed(node, v) ?? composition(node, v) ?? waves(node, v);
        return a ? build(node, v, a) : null;
    } catch (e) {
        if (e.code || e instanceof RangeError) return null;
        throw e;
    }
}
