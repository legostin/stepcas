// calculus/study/composition — bounded monotone outer functions and
// logarithmic differentiation of positive real variable powers.
import { containsVar, fn, mul, pow, substitute } from '../../core/ast.js';
import { Q } from '../../core/rational.js';
import { IntervalSet, piNode } from '../../solve/index.js';
import { formulaDomain, quickDerivative } from '../derivative/index.js';
import { simp, N0, E_ } from '../display.js';
import { elementary } from './elementary.js';
import { mixed } from './mixed.js';

const empty = IntervalSet.empty;
const flip = (chart) => ({ positive: chart.negative, negative: chart.positive, zero: chart.zero });
export function composition(node, v) {
    let name, arg;
    if (node.type === 'pow' && containsVar(node.exp, v) && (node.base.name === 'e' || containsVar(node.base, v))) {
        name = 'exp';
        arg = node.base.name === 'e' ? node.exp : mul(node.exp, fn('ln', node.base));
    } else if (node.type === 'fn' && ['exp', 'atan', 'acot'].includes(node.name)) {
        name = node.name;
        arg = node.args[0];
    } else return null;
    const g = elementary(arg, v) ?? mixed(arg, v);
    if (!g?.first || g.extended) return null;
    const { domain, singular } = g;
    const required = formulaDomain(node, v);
    if (!required || required.cycle || !domain.minus(required).isEmpty() || !required.minus(domain).isEmpty()) return null;
    const positive = name === 'exp',
        reverse = name === 'acot';
    const apply = (x) => simp(positive ? pow(E_, x) : fn(name, x));
    const first = reverse ? flip(g.first) : g.first;
    const values = positive || reverse ? { positive: domain, negative: empty(), zero: empty() } : g.values;
    let second = g.outerCurvature?.(name) ?? null;
    if (!second && positive && g.second?.negative.isEmpty() && !singular?.parts.length) {
        const zero = first.zero.intersect(g.second.zero);
        second = { positive: domain.minus(zero), negative: empty(), zero };
    }
    function value(x) {
        return apply(g.value?.(x) ?? simp(substitute(arg, { [v]: x })));
    }
    function limit(t, side, slope) {
        const y = g.limit(t, side);
        if (y) return apply(y);
        // An unbounded end of an increasing piece tends to +∞ on
        // its right and -∞ on its left. Reverse these for a decrease.
        const direction = side * slope * (reverse ? -1 : 1);
        if (positive) return direction < 0 ? N0 : null;
        return piNode(reverse ? Q.of(direction > 0 ? 0 : 1) : Q.HALF.mul(direction));
    }
    return {
        domain,
        singular,
        values,
        first,
        second,
        value,
        limit,
        inner: arg,
        logOf: positive ? arg : null,
        reason: positive ? 'powerLog' : 'outerAngle',
        inverse: !positive,
        orientation: reverse ? -1 : 1,
        proof: quickDerivative(arg, v),
    };
}
