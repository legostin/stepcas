// solve/radicalorder — exact signs of expressions built from rational functions and real square roots.

import { add, containsVar, freeVars, mapNode, mul, neg, nodeKey, nodeSize, nodeSome, num, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { MathError } from '../core/rational.js';
import { collectTerms } from '../core/expand.js';
import { numDen } from '../core/fractions.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { N0, N1, expd, simpOr, sq, tex } from './common.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { polynomialSigns, ratParts } from './signs.js';

const skip = Symbol();
const empty = IntervalSet.empty;
const rev = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '!=': '!=', '=': '=' };

const negate = (s) => ({ positive: s.negative, negative: s.positive, zero: s.zero });
const parts = (positive, zero, region) => ({ positive, zero, negative: region.minus(positive).minus(zero) });
const select = (s, op) => {
    if (op === '=') return s.zero;
    if (op === '!=') return s.positive.union(s.negative);
    const half = op[0] === '>' ? s.positive : s.negative;
    return op.length === 2 ? half.union(s.zero) : half;
};
function product(a, b, region) {
    const positive = a.positive.intersect(b.positive).union(a.negative.intersect(b.negative));
    return parts(positive, a.zero.union(b.zero), region);
}

const exponent = (n) => numValue(n.exp) ?? (n.exp.type === 'div' ? numValue(simpOr(n.exp)) : null);
function rootArg(n) {
    if (n.type === 'fn') {
        if (n.name === 'sqrt' || (n.name === 'root' && numValue(n.args[1])?.eq(2))) return n.args[0];
    }
    if (n.type === 'pow' && exponent(n)?.d === 2n) return n.base;
    return null;
}
export const variableSquareRoot = (node, x) =>
    nodeSome(node, (n) => {
        const a = rootArg(n);
        return a && containsVar(a, x);
    });

// Replace roots from the inside out. Record restrictions before any
// cancellation. Each radicand then only involves earlier root symbols.
function prepare(node, x) {
    if (!variableSquareRoot(node, x) || nodeSize(node) > 256 || freeVars(node).some((v) => v !== x)) return null;
    const roots = [],
        conditions = [],
        known = new Map(),
        names = {};
    const restore = (n) => substitute(n, names);
    const lifted = mapNode(node, (n) => {
        const arg = rootArg(n) ?? (n.type === 'fn' && n.name === 'abs' ? pow(n.args[0], num(2)) : null);
        if (arg) {
            if (n.type === 'pow' && (exponent(n).n > 15n || exponent(n).n < -15n)) throw skip;
            const key = nodeKey(arg);
            if (!known.has(key)) {
                if (roots.length >= 3) throw skip;
                const name = '@sqrt' + roots.length;
                roots.push({ name, arg });
                names[name] = sq(restore(arg));
                known.set(key, sym(name));
                conditions.push({ expr: arg, op: '>=', root: name });
            }
            if (n.type === 'pow' && exponent(n).isNeg()) conditions.push({ expr: arg, op: '!=' });
            return n.type === 'pow' ? pow(known.get(key), num(exponent(n).n)) : known.get(key);
        }
        if (n.type === 'fn' || (n.type === 'sym' && n.name !== x)) throw skip;
        if (n.type === 'div') conditions.push({ expr: n.den, op: '!=' });
        if (n.type === 'pow') {
            const e = numValue(n.exp);
            if (!e?.isInt() || e.n > 16n || e.n < -16n) throw skip;
            if (e.isNeg()) conditions.push({ expr: n.base, op: '!=' });
        }
    });
    return { roots, conditions, lifted, restore };
}

function analyze(node, x, domainOnly, explain, solveRational) {
    const input = prepare(node, x);
    if (!input) return null;
    const { roots, conditions, lifted, restore } = input;
    const where = (s, l) => x + ' \\in ' + intervalTex(s, l);
    const formula = (expr, op, set, scope) =>
        eachLanguage(
            (l) =>
                (scope && !scope.isAll() ? where(scope, l) + ',\\quad ' : '') +
                tex(rel(op, restore(expr), N0), l) +
                '\\quad\\Longrightarrow\\quad ' +
                where(set, l),
        );
    // Simplify powers of earlier radicals as well, e.g. (sqrt(x))²=x
    // when a comparison still involves a different square root.
    function reduce(expr) {
        let result = expd(expr);
        for (let i = roots.length - 1; i >= 0; i--) {
            if (!result || nodeSize(result) > 2048) throw skip;
            const { name, arg } = roots[i];
            if (!containsVar(result, name)) continue;
            const terms = collectTerms(result, name);
            if (!terms) continue;
            const summands = [];
            for (const [j, c] of terms) {
                if (!Number.isInteger(j) || j < 0 || j > 16) throw skip;
                summands.push(mul(c, pow(arg, num(Math.floor(j / 2))), j % 2 ? sym(name) : N1));
            }
            result = expd(add(summands));
        }
        if (!result) throw skip;
        return result;
    }
    const zeros = new Map();
    let budget = 150;
    function signs(expr, region, op = '>', steps = null) {
        if (--budget < 0 || nodeSize(expr) > 2048) throw skip;
        if (region.isEmpty()) return parts(empty(), empty(), region);
        const distinct = op === '!=';
        const index = roots.findLastIndex((r) => containsVar(expr, r.name));
        if (index < 0) {
            const fraction = ratParts(expr, x);
            if (!fraction) throw skip;
            const polynomial = (p) => {
                const s = polynomialSigns(p);
                if (!s) throw skip;
                return parts(s.positive.intersect(region), s.zero.intersect(region), region);
            };
            const den = polynomial(fraction.L);
            if (!den.zero.isEmpty()) throw skip;
            return product(polynomial(fraction.N), den, region);
        }
        const { num: n, den } = numDen(expr, { cancel: false });
        if (!numValue(den)?.isOne()) {
            const bottom = signs(den, region);
            if (!bottom.zero.isEmpty()) throw skip;
            const top = signs(n, region);
            const result = product(top, bottom, region);
            if (steps) {
                const sub = [];
                for (const [scope, test, sign, title] of [
                    [bottom.positive, op, '>', msg('solve.inequality.positiveDen')],
                    [bottom.negative, rev[op], '<', msg('solve.inequality.negativeDen')],
                ]) {
                    if (scope.isEmpty()) continue;
                    const set = select(top, test).intersect(scope);
                    sub.push({
                        rule: sign === '>' ? 'radical-den-positive' : 'radical-den-negative',
                        title,
                        tex: eachLanguage(
                            (l) =>
                                tex(rel(sign, restore(den), N0), l) +
                                ',\\quad ' +
                                tex(rel(test, restore(n), N0), l) +
                                '\\quad\\Longrightarrow\\quad ' +
                                where(set, l),
                        ),
                        data: { scope, set },
                    });
                }
                steps.push(
                    step({
                        rule: 'radical-quotient',
                        title: msg('solve.inequality.rootQuotient'),
                        tex: formula(expr, op, select(result, op)),
                        text: msg(distinct ? 'solve.inequality.distinctDenominator' : 'solve.inequality.rootDenominator'),
                        sub,
                    }),
                );
            }
            return result;
        }
        // t=sqrt(F). Reduce even powers to F^i and odd ones to t F^i.
        const { name, arg } = roots[index];
        const terms = collectTerms(n, name);
        if (!terms) throw skip;
        const values = [[], []];
        for (const [k, c] of terms) {
            if (!Number.isInteger(k) || k < 0 || k > 16) throw skip;
            values[k % 2].push(k < 2 ? c : mul(c, pow(arg, num(Math.floor(k / 2)))));
        }
        let A = expd(add(values[0])),
            B = expd(add(values[1]));
        if (!A || !B) throw skip;
        if (numValue(B)?.isZero()) return signs(A, region, op, steps);
        let b = signs(B, region);
        const flip = b.positive.isEmpty() && !b.negative.isEmpty();
        if (flip) {
            b = negate(b);
            B = simpOr(neg(B));
            A = simpOr(neg(A));
            op = rev[op];
        }
        const right = simpOr(neg(A));
        const zero = zeros.get(name);
        if (!zero) throw skip;
        const left = parts(b.positive.minus(zero), b.zero.union(zero.intersect(region)), region);
        const rhs = signs(right, region);
        const leftNonneg = region.minus(left.negative),
            rightNonneg = region.minus(rhs.negative);
        const wins = leftNonneg.intersect(rhs.negative),
            loses = left.negative.intersect(rightNonneg);
        const both = leftNonneg.intersect(rightNonneg),
            negative = left.negative.intersect(rhs.negative);
        const magnitude = reduce(mul(pow(B, num(2)), arg));
        const square = reduce(pow(right, num(2)));
        if (!magnitude || !square) throw skip;
        const diff = add(magnitude, neg(square));
        // When both sides are negative the comparison between their
        // squares reverses. Keep its entire derivation inside that case.
        const cases = [];
        let positive = wins,
            equal = empty();
        if (steps) {
            for (const [scope, r, title] of [
                [wins, 1, msg('solve.inequality.leftHigher')],
                [loses, -1, msg('solve.inequality.rightHigher')],
            ]) {
                if (scope.isEmpty()) continue;
                const keep = op === '!=' || (op !== '=' && (op[0] === '>') === r > 0);
                cases.push({
                    rule: 'radical-sign-case',
                    title,
                    tex: eachLanguage((l) => where(scope, l)),
                    text: msg(keep ? 'solve.inequality.keepWhole' : 'solve.inequality.omitWhole'),
                    data: { scope, keep },
                });
            }
        }
        for (const [scope, test, reverse] of [
            [both, op, false],
            [negative, rev[op], true],
        ]) {
            if (scope.isEmpty()) continue;
            let proof = steps ? [] : null;
            const norm = signs(diff, scope, test, proof);
            positive = positive.union(reverse ? norm.negative : norm.positive);
            equal = equal.union(norm.zero);
            if (!steps) continue;
            const set = select(norm, test);
            const condition = rel(test, restore(magnitude), restore(square));
            if (solveRational && !roots.some((r) => containsVar(diff, r.name)) && containsVar(diff, x) && test !== '!=' && test !== '=') {
                const calc = solveRational(condition);
                if (calc.set && !calc.approx && calc.set.intersect(scope).equals(set)) proof = calc.steps;
            }
            cases.push({
                rule: reverse ? 'radical-square-negative' : 'radical-square-positive',
                title: msg(reverse ? 'solve.inequality.negativeSquare' : 'solve.inequality.nonnegativeSquare'),
                tex: eachLanguage((l) => where(scope, l) + '\\colon\\quad ' + tex(condition, l) + '\\quad\\Longrightarrow\\quad ' + where(set, l)),
                text: msg(distinct ? 'solve.inequality.distinctSquare' : reverse ? 'solve.inequality.negativeFlip' : 'solve.inequality.positiveKeep'),
                data: { scope, condition, set },
                sub: proof,
            });
        }
        const result = parts(positive, equal, region);
        if (steps) {
            const lhs = simpOr(mul(B, sym(name)));
            const comparison = rel(op, restore(lhs), restore(right));
            steps.push(
                step({
                    rule: 'radical-compare',
                    title: msg('solve.inequality.compareSigns'),
                    tex: eachLanguage((l) => tex(comparison, l) + '\\quad\\Longrightarrow\\quad ' + where(select(result, op), l)),
                    text: msg('solve.inequality.compareBeforeSquare'),
                    data: { comparison, region },
                    sub: cases,
                }),
            );
        }
        return flip ? negate(result) : result;
    }
    let domain = IntervalSet.all();
    const sub = [],
        steps = [];
    for (const { expr, op, root } of conditions) {
        const detail = explain ? [] : null;
        const before = domain;
        const s = signs(expr, domain, op, detail);
        if (root) zeros.set(root, s.zero);
        domain = select(s, op);
        if (explain && containsVar(restore(expr), x)) {
            sub.push({
                rule: 'radical-restriction',
                title: msg(root ? 'solve.inequality.rootRestriction' : 'solve.inequality.denRestriction'),
                tex: formula(expr, op, domain, before),
                sub: detail,
            });
        }
        if (domain.isEmpty()) break;
    }
    if (domainOnly) return domain;
    const texDomain = eachLanguage((l) => where(domain, l));
    if (explain) steps.push(step({ rule: 'radical-domain', title: msg('solve.inequality.rootDomain'), tex: texDomain, sub, data: { domain } }));
    const s = signs(add(lifted.lhs, neg(lifted.rhs)), domain, node.op, explain ? steps : null);
    const set = select(s, node.op);
    if (explain && !domain.isEmpty())
        steps.push(step({ rule: 'radical-union', title: msg('solve.inequality.rootUnion'), tex: eachLanguage((l) => where(set, l)), data: { set } }));
    return { set, steps, type: 'radical', approx: false, odz: { set: domain, tex: texDomain, text: msg('solve.inequality.rootDomain') } };
}
function attempt(node, x, only, steps, solveRational) {
    try {
        return analyze(node, x, only, steps, solveRational);
    } catch (e) {
        if (e === skip || e instanceof MathError || e instanceof RangeError) return null;
        throw e;
    }
}
export const radicalDomain = (node, x) => attempt(node, x, true, false);
export const radicalOrder = (node, x, steps, solveRational) => attempt(node, x, false, steps, solveRational);
