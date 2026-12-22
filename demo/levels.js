// Worker-side graph data. The solver's exact sets decide every count and
// membership. Floating point is used only to place points on the drawing.
import { IntervalSet, add, div, evaluate, neg, num, simplify, toTex, toText } from '../src/index.js';

function levels(ends) {
    if (!ends.length) return [num(-1), num(0), num(1)];
    const low = ends[0].node,
        high = ends.at(-1).node;
    const step = ends.length === 1 ? num(1) : div(add(high, neg(low)), num(4));
    const out = [simplify(add(low, neg(step)))];
    for (const [i, e] of ends.entries()) {
        if (i) out.push(simplify(div(add(ends[i - 1].node, e.node), num(2))));
        out.push(e.node);
    }
    out.push(simplify(add(high, step)));
    return out;
}

function branch({ region, image, slope, flat }) {
    const { lo, hi } = region.parts[0];
    const y = image.parts[0];
    const lower = y.lo?.x ?? -Infinity,
        upper = y.hi?.x ?? Infinity;
    return { lo, hi, image, slope, flat, left: slope < 0 ? upper : lower, right: slope < 0 ? lower : upper, roots: [] };
}

// The selected height belongs to the open image. Monotonicity gives a
// unique abscissa. Never evaluate at a pole, including during bracketing.
function locate(p, y, f, unit) {
    let lo = p.lo?.x ?? (p.hi?.x ?? 0) - unit;
    let hi = p.hi?.x ?? (p.lo?.x ?? 0) + unit;
    function below(x) {
        return p.slope * (f(x) - y) < 0;
    }
    for (let i = 0; !p.lo && !below(lo) && i < 32; i++) lo -= unit * 2 ** i;
    for (let i = 0; !p.hi && below(hi) && i < 32; i++) hi += unit * 2 ** i;
    for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (mid === lo || mid === hi) break;
        if (below(mid)) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function makePlot(result, x, a, lang) {
    const data = (rule) => result.steps.find((s) => s.rule === rule)?.data;
    const study = result.kind === 'study';
    const { expr, domain } = study ? result : data('parameter-function');
    const images = study ? result.pieces : result.steps.find((s) => s.rule === 'parameter-images')?.sub.map((s) => s.data);
    if (!images?.length) return null;
    const pieces = images.map(branch);
    const points = study ? result.points : (data('parameter-heights')?.points ?? []);
    const fixed = data('parameter-fixed')?.fixed.pointList ?? [];
    const ends = IntervalSet.points(pieces.flatMap((p) => [p.image.parts[0].lo, p.image.parts[0].hi]).filter(Boolean)).pointList;
    if (ends.length > 10 || pieces.length > 16) return null;
    const samples = levels(ends);
    // Evaluate exact boundary heights once. Re-evaluating sqrt(2-x²) at a
    // rounded ±sqrt(2) can make the radicand slightly negative.
    const heights = new Map(points.map((p) => [evaluate(p.at), evaluate(p.value)]));
    const f = (v) => heights.get(v) ?? evaluate(expr, { [x]: v });
    const cuts = pieces
        .flatMap((p) => [p.lo, p.hi])
        .filter(Boolean)
        .map((e) => e.x);
    const unit = cuts.length ? Math.max(...cuts) - Math.min(...cuts) || 1 : 1;
    const values = samples.map((n) => evaluate(n));
    const span = values.at(-1) - values[0];
    if (!Number.isFinite(span) || span <= 0 || values.some((y, i) => i && y - values[i - 1] < 0.012 * span)) return null;
    const ymin = values[0] - 0.1 * span,
        ymax = values.at(-1) + 0.1 * span;
    const states = [];
    for (const [i, t] of samples.entries()) {
        const y = values[i];
        const { count } = result.rootCounts.find((c) => c.set.contains(t));
        const dots = [],
            segments = [];
        for (const [j, p] of pieces.entries()) {
            if (!p.image.contains(t)) continue;
            if (p.flat) {
                segments.push(j);
                continue;
            }
            const root = locate(p, y, f, unit);
            if (!Number.isFinite(root) || !(Math.abs(f(root) - y) <= span * 1e-6)) return null;
            p.roots.push(root);
            dots.push({ x: root });
        }
        for (const p of points) if (p.image.contains(t)) dots.push({ x: evaluate(p.at), label: toText(p.at, { lang }), extremum: p.extremum });
        for (const e of fixed) dots.push({ x: e.x, label: toText(e.node, { lang }), fixed: true });
        if ((segments.length ? Infinity : dots.length) !== count) return null;
        states.push({
            value: y,
            label: toText(t, { lang }),
            tex: toTex(t, { lang }),
            count,
            dots,
            segments,
            answer: (study ? result.range : result.set).contains(t),
        });
    }

    const bounds = [...cuts, ...states.flatMap((s) => s.dots.map((d) => d.x))];
    const low = bounds.length ? Math.min(...bounds) : -1,
        high = bounds.length ? Math.max(...bounds) : 1;
    const padding = (high - low) * 0.16 || 1;
    const xmin = low - padding,
        xmax = high + padding;
    if (!Number.isFinite(xmax - xmin) || !(xmax > xmin)) return null;
    const holes = [],
        curves = [];
    for (const p of pieces) {
        for (const [e, y] of [
            [p.lo, p.left],
            [p.hi, p.right],
        ]) {
            if (e && !domain.contains(e) && Number.isFinite(y) && !holes.some((h) => h.x === e.x && h.y === y))
                holes.push({ x: e.x, y, label: toText(e.node, { lang }), ...(result.jumps?.contains(e) ? { jump: true } : {}) });
        }
        let lo = p.lo?.x ?? xmin,
            hi = p.hi?.x ?? xmax;
        // Clip the branch at the visible height bounds before sampling.
        for (const y of [ymin, ymax]) {
            if (!(Math.min(p.left, p.right) < y && y < Math.max(p.left, p.right))) continue;
            const cut = locate(p, y, f, unit);
            if (p.slope > 0 ? y === ymin : y === ymax) lo = Math.max(lo, cut);
            else hi = Math.min(hi, cut);
        }
        const xs = [lo, ...p.roots, hi];
        if (!p.flat) for (let j = 1; j < 128; j++) xs.push(lo + ((hi - lo) * j) / 128);
        // A jump has two different heights at the same x. Draw each
        // open end from its own branch limit, without evaluating f there.
        const curve = xs
            .sort((u, v) => u - v)
            .map((u) => [u, u === p.lo?.x && Number.isFinite(p.left) ? p.left : u === p.hi?.x && Number.isFinite(p.right) ? p.right : f(u)]);
        if (curve.some(([u, v]) => !Number.isFinite(u) || !Number.isFinite(v) || v > ymax + span * 1e-5 || v < ymin - span * 1e-5)) return null;
        curves.push(curve);
    }
    const start = study ? states.findIndex((s) => s.dots.some((d) => d.extremum)) : states.findIndex((s) => s.answer);
    return {
        study,
        period: result.period ? toText(result.period, { lang }) : null,
        x,
        a,
        xmin,
        xmax,
        ymin,
        ymax,
        curves,
        holes,
        states,
        start: start < 0 ? Math.floor(states.length / 2) : start,
    };
}

export function levelPlot(result, fields, lang) {
    if (result.kind !== 'study' && !result.steps.some((s) => s.rule === 'parameter-function')) return null;
    try {
        const x = fields.v?.trim() || 'x';
        return makePlot(result, x, fields.param?.trim() || (x === 'a' ? 'b' : 'a'), lang);
    } catch {
        // A plot is optional. Never lose the symbolic solution to a display limit.
        return null;
    }
}
