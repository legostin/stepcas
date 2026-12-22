// calculus/study/waves — prove a period from the arguments, then intersect
// periodic sign charts with one half-open interval in radians.
import { freeVars, mapNode, nodeEquals, nodeSome, num, numValue, rel, sym } from '../../core/ast.js';
import { Poly } from '../../core/poly.js';
import { Q, bigGcd, bigLcm } from '../../core/rational.js';
import { IntervalSet, angle, arcs, phaseOf, piNode, periodicInequality, openPeriodicDomain, reduceArcs, selectArcs } from '../../solve/index.js';
import { quickDerivative } from '../derivative/index.js';

export function cycleOf(set, period) {
    return reduceArcs(
        arcs(
            phaseOf(period),
            set.parts.map(({ lo, hi, loC, hiC }) => ({ lo: phaseOf(lo.node), hi: phaseOf(hi.node), loC, hiC })),
        ),
    );
}

// Require polynomial combinations. A removable singularity such as
// cos(x) tan(x) would not have the infinite limit used for tangent poles.
function periodOf(node, v) {
    const atoms = [];
    let unit = Q.ONE;
    if (freeVars(node).some((a) => a !== v)) return null;
    const z = v === 't' ? 'u' : 't';
    const expr = mapNode(node, (n) => {
        if (n.type !== 'fn' || !['sin', 'cos', 'tan', 'cot'].includes(n.name)) return;
        const a = angle(n.args[0], v);
        if (!a || !a.k.abs().le(64)) return;
        const pole = ['tan', 'cot'].includes(n.name);
        const p = Q.of(pole ? 1 : 2).div(a.k.abs());
        unit = atoms.length ? new Q(bigLcm(p.n, unit.n), bigGcd(p.d, unit.d)) : p;
        atoms.push({ n, pole });
        return sym(z);
    });
    if (
        !atoms.length ||
        atoms.length > 12 ||
        freeVars(expr).includes(v) ||
        nodeSome(expr, (n) => {
            if (n.type === 'div') return !numValue(n.den)?.sign();
            if (n.type === 'pow') {
                const q = numValue(n.exp);
                return !q?.isInt() || q.isNeg() || q.gt(12);
            }
            return n.type === 'fn';
        })
    )
        return null;
    const single = atoms.every((a) => nodeEquals(a.n, atoms[0].n));
    const poly = single && Poly.fromNode(expr, z);
    if (atoms.some((a) => a.pole) && !(poly?.degree > 0)) return null;
    if (poly && poly.degree > 0 && !atoms[0].pole) {
        let even = true;
        for (let i = 1; i <= poly.degree; i += 2) if (!poly.coeff(i).isZero()) even = false;
        if (even) unit = unit.div(2);
    }
    return { period: piNode(unit), pole: atoms[0].pole };
}

export function waves(node, v) {
    const info = periodOf(node, v);
    if (!info) return null;
    const { period, pole } = info;
    const window = IntervalSet.interval(0, period, true, false);
    const open = pole && openPeriodicDomain(node, v);
    const domain = pole ? open && selectArcs(open, window) : window;
    if (!domain || domain.isEmpty()) return null;
    function chart(f) {
        function solve(op) {
            const cycle = periodicInequality(rel(op, f, num(0)), v)?.cycle;
            return cycle && selectArcs(cycle, window)?.intersect(domain);
        }
        const positive = solve('>'),
            negative = solve('<');
        if (!positive || !negative || !positive.intersect(negative).isEmpty()) return null;
        return { positive, negative, zero: domain.minus(positive.union(negative)) };
    }
    const derivative = quickDerivative(node, v);
    const first = chart(derivative);
    if (!first) return null;
    return { domain, window, period, first, values: chart(node), second: chart(quickDerivative(derivative, v)), limit: () => null };
}
