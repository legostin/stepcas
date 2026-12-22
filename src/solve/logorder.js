// solve/logorder — preserve the sign of logarithmic and exponential comparisons on their real domain.
import {
    add,
    containsVar,
    div,
    fn,
    freeVars,
    mapNode,
    mul,
    neg,
    nodeEquals,
    nodeKey,
    nodeSize,
    nodeSome,
    num,
    numValue,
    pow,
    rel,
    substitute,
    sym,
} from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { numDen } from '../core/fractions.js';
import { Poly } from '../core/poly.js';
import { MathError, Q } from '../core/rational.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { N0, N1, expd, qGcd, simpOr, tex } from './common.js';
import { baseInfo, baseNode, E_SYM, isE } from './exponential.js';
import { endOf, intervalTex, IntervalSet } from './intervals.js';
import { polynomialSigns, ratParts } from './signs.js';

const skip = Symbol();
const less = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '=': '=', '!=': '!=' };
const difference = (a, b) => simpOr(add(a, neg(b)));
const positivePower = (b, n) => (n === 1n ? b : pow(b, num(n)));
const isLog = (n) => n.type === 'fn' && ['ln', 'log', 'lg'].includes(n.name);
const hasLog = (n) => nodeSome(n, isLog);
const logBase = (n) => (n.name === 'log' ? n.args[0] : n.name === 'lg' ? num(10) : E_SYM);
const powVar = (n, x) => n.type === 'pow' && containsVar(n.exp, x);
export const varyingPower = (node, x) => nodeSome(node, (n) => powVar(n, x) && containsVar(n.base, x));
export const varyingLog = (node, x) => nodeSome(node, (n) => isLog(n) && containsVar(logBase(n), x));
export function orderInput(node, x) {
    return (
        varyingLog(node, x) ||
        varyingPower(node, x) ||
        nodeSome(node, (n) => (n.type === 'div' && hasLog(n.den)) || (n.type === 'pow' && numValue(n.exp)?.isNeg() && hasLog(n.base)))
    );
}

// Exact signs from factors and their multiplicities. Record poles before
// simplifying the input, even for a fraction which reduces to a constant.
function rationalSet(expr, op, x) {
    const f = ratParts(expr, x);
    if (!f) throw skip;
    const top = polynomialSigns(f.N),
        bottom = polynomialSigns(f.L);
    if (!top || !bottom) throw skip;
    const zero = top.zero.minus(bottom.zero);
    if (op === '=') return zero;
    const nonzero = top.zero.union(bottom.zero).complement();
    if (op === '!=') return nonzero;
    const negative = top.positive.minus(bottom.positive).union(bottom.positive.minus(top.positive)).intersect(nonzero);
    const half = op[0] === '<' ? negative : nonzero.minus(negative);
    return op.length === 2 ? half.union(zero) : half;
}

// Use formal symbols for natural logarithms. A linear form in them
// compares two products of positive numbers. We only replace signs,
// never numerical values in an unevaluated sum.
function logarithms(x) {
    const known = new Map(),
        args = new Map(),
        names = {};
    function L(value) {
        const u = simpOr(value);
        if (isE(u)) return N1;
        if (numValue(u)?.isOne()) return N0;
        if (freeVars(u).some((v) => v !== x)) throw skip;
        const info = baseInfo(u);
        const a = info ? baseNode(info.c) : u;
        const key = nodeKey(a);
        if (!known.has(key)) {
            if (known.size >= 10) throw skip;
            const name = '@ln' + known.size;
            known.set(key, sym(name));
            args.set(name, a);
            names[name] = fn('ln', a);
        }
        const t = known.get(key);
        return info && !info.k.isOne() ? mul(num(info.k), t) : t;
    }
    const lift = (n) => mapNode(n, (a) => (isLog(a) ? div(L(a.args.at(-1)), L(logBase(a))) : undefined));
    const restore = (n) => substitute(n, names);
    const proofs = [];
    function linear(terms) {
        const scale = terms.reduce((g, [, c]) => qGcd(g, c.abs()), Q.ZERO);
        const left = [],
            right = [],
            original = [];
        for (const [name, c] of terms) {
            if (c.isZero()) continue;
            const k = c.div(scale);
            if (!k.isInt() || k.abs().gt(16)) throw skip;
            original.push(mul(num(c), sym(name)));
            (k.isPos() ? left : right).push(positivePower(args.get(name), k.abs().n));
        }
        const result = difference(mul(left), mul(right));
        const symbol = '@factor' + proofs.length;
        proofs.push({ symbol, form: restore(simpOr(add(original))), result });
        return sym(symbol);
    }
    // Factor a homogeneous polynomial in two logs without dividing by
    // either one. If d > deg P(t,1), put the missing powers of the second
    // logarithm back. A zero at log(u)=0 must not disappear.
    function factor(s) {
        const vars = freeVars(s).filter((v) => args.has(v));
        if (!vars.length) return s;
        if (s.type === 'mul') return mul(s.args.map(factor));
        if (s.type === 'pow' && numValue(s.exp)?.isInt() && numValue(s.exp).isPos()) return pow(factor(s.base), s.exp);
        if (s.type === 'sym') return linear([[s.name, Q.ONE]]);
        const expanded = expd(s);
        if (!expanded || nodeSize(expanded) > 1200) throw skip;
        const all = freeVars(expanded).filter((v) => args.has(v));
        if (!all.length) return expanded;
        for (const name of all) {
            const parts = collectTerms(expanded, name);
            if (!parts) throw skip;
            if (parts.size === 1) {
                const [[k, c]] = parts;
                if (!Number.isInteger(k) || k <= 0 || k > 16) throw skip;
                return mul(factor(c), positivePower(linear([[name, Q.ONE]]), BigInt(k)));
            }
        }
        if (containsVar(expanded, x)) {
            // Collect powers of x and check that the corresponding log
            // polynomials are all proportional, as in (x-h)(ln u-ln v).
            const groups = collectTerms(expanded, x);
            if (!groups || !groups.size) throw skip;
            const [base] = groups.values();
            const parts = [];
            for (const [k, g] of groups) {
                if (!Number.isInteger(k) || k < 0 || k > 16) throw skip;
                const ratio = numValue(simpOr(div(g, base)));
                if (!ratio) throw skip;
                parts.push(mul(num(ratio), pow(sym(x), num(k))));
            }
            return mul(add(parts), factor(base));
        }
        const coeffs = all.map((name) => {
            const parts = collectTerms(expanded, name);
            return parts.size === 2 && parts.has(0) && parts.has(1) ? numValue(parts.get(1)) : null;
        });
        if (coeffs.every(Boolean) && numValue(substitute(expanded, Object.fromEntries(all.map((n) => [n, N0]))))?.isZero())
            return linear(all.map((n, i) => [n, coeffs[i]]));
        if (all.length !== 2) throw skip;
        const [a, b] = all;
        const parts = collectTerms(expanded, a);
        let degree;
        const coeff = [];
        for (const [i, c] of parts) {
            const p = collectTerms(c, b);
            if (p?.size !== 1) throw skip;
            const [[j, v]] = p;
            degree ??= i + j;
            if (![i, j].every((n) => Number.isInteger(n) && n >= 0) || i + j !== degree || degree > 12 || !numValue(v)) throw skip;
            coeff.push([i, numValue(v)]);
        }
        const cs = Array(degree + 1).fill(Q.ZERO);
        for (const [i, c] of coeff) cs[i] = c;
        const p = new Poly(cs);
        const { constant, factors } = p.factor();
        const product = [num(constant)];
        if (p.degree < degree) product.push(pow(factor(sym(b)), num(degree - p.degree)));
        for (const { poly, mult } of factors) {
            if (poly.degree !== 1) throw skip;
            const form = linear([
                [a, poly.coeff(1)],
                [b, poly.coeff(0)],
            ]);
            product.push(positivePower(form, BigInt(mult)));
        }
        return mul(product);
    }
    function fraction(lifted) {
        // Clear inner sums of fractions before handling an outer power
        // or quotient, e.g. (1/log_b x - 1)/(1/log_b x + 1).
        const flat = mapNode(lifted, (a) => {
            if (a.type !== 'add') return;
            const { num: n, den } = numDen(a, { cancel: false });
            if (nodeSize(n) + nodeSize(den) > 1500) throw skip;
            return numValue(den)?.isOne() ? n : div(n, den);
        });
        return numDen(flat, { cancel: false });
    }
    function reduce(lifted) {
        proofs.length = 0;
        const { num: n, den } = fraction(lifted);
        const top = factor(n),
            bottom = factor(den);
        const replace = (expr, field) => substitute(expr, Object.fromEntries(proofs.map((p) => [p.symbol, p[field]])));
        const rational = simpOr(replace(mul(top, bottom), 'result'));
        const factored = replace(simpOr(div(top, bottom)), 'form');
        const combined = restore(numValue(den)?.isOne() ? n : div(n, den));
        return { rational, combined, factored, proofs: [...proofs] };
    }
    // If a quadratic factor has irrational roots, keep the actual
    // logarithmic coordinate instead of trying to factor it over Q.
    // With b>1, ln(b) is strictly positive and its powers may be dropped
    // after verifying homogeneity of numerator and denominator separately.
    function ratio(lifted, op) {
        const { num: n, den } = fraction(lifted);
        const keys = freeVars(add(n, den));
        if (keys.length !== 2 || keys.some((k) => !args.has(k))) throw skip;
        const constant = keys.find((k) => numValue(args.get(k))?.gt(1));
        if (!constant) throw skip;
        const variable = keys.find((k) => k !== constant);
        const value = args.get(variable),
            b = args.get(constant);
        const p = Poly.fromNode(value, x);
        if (p?.degree !== 1 || !p.lead.isPos()) throw skip;
        const t = sym(x === 't' ? 'u' : 't');
        const removeScale = (e) => {
            const parts = collectTerms(substitute(e, { [variable]: mul(t, sym(constant)) }), constant);
            if (parts?.size !== 1) throw skip;
            return [...parts.values()][0];
        };
        const top = removeScale(n),
            bottom = removeScale(den);
        const condition = rel(op, simpOr(div(top, bottom)), N0);
        const values = rationalSet(condition.lhs, op, t.name).intersect(rationalSet(bottom, '!=', t.name));
        const inverse = (e) => simpOr(div(add(e, num(p.coeff(0).neg())), num(p.lead)));
        const limit = (end) => {
            if (!Number.isFinite(end.x) || Math.abs(end.x) > 256) throw skip;
            const mapped = endOf(inverse(pow(b, end.node)));
            if (!Number.isFinite(mapped.x)) throw skip;
            return mapped;
        };
        const edge = endOf(inverse(N0));
        const pieces = values.parts.map(({ lo, hi, loC, hiC }) => ({ lo: lo ? limit(lo) : edge, hi: hi ? limit(hi) : null, loC, hiC }));
        // Refuse if finite precision collapses two distinct endpoints.
        const set = new IntervalSet(pieces);
        if (
            set.parts.length !== values.parts.length ||
            set.pointList.length !== values.pointList.length ||
            pieces.some((a, i) => values.parts[i].lo && a.lo.x <= edge.x)
        )
            throw skip;
        return { set, values, condition, t, definition: rel('=', t, fn('log', b, value)), back: rel('=', sym(x), inverse(pow(b, t))) };
    }
    return { L, lift, reduce, ratio };
}

// Direct comparisons are especially useful for teaching monotonicity.
// Keep three separate cases when the base can equal one.
function direct(lhs, rhs, x) {
    if (isLog(lhs) && containsVar(logBase(lhs), x)) {
        const base = logBase(lhs),
            arg = lhs.args.at(-1);
        if (isLog(rhs) && nodeEquals(logBase(rhs), base)) return { base, left: arg, right: rhs.args.at(-1), log: true };
        const c = numValue(rhs);
        if (c && c.abs().n <= 16n && c.d <= 16n) return { base, left: positivePower(arg, c.d), right: simpOr(pow(base, num(c.n))), log: true };
    }
    if (powVar(lhs, x) && containsVar(lhs.base, x)) {
        const base = lhs.base;
        if (rhs.type === 'pow' && nodeEquals(base, rhs.base)) return { base, left: lhs.exp, right: rhs.exp };
        if (numValue(rhs)?.isOne()) return { base, left: lhs.exp, right: N0 };
        if (nodeEquals(rhs, base)) return { base, left: lhs.exp, right: N1 };
    }
    return null;
}

export function baseComparison({ lhs, rhs, op }, x) {
    const same = direct(lhs, rhs, x);
    const pair = same ?? direct(rhs, lhs, x);
    return pair && { ...pair, cmp: same ? op : less[op] };
}
function analyze(node, x, domainOnly, explain, solveRational) {
    if (nodeSize(node) > 220 || !orderInput(node, x) || freeVars(node).some((v) => v !== x)) return null;
    const { lift, L, reduce, ratio } = logarithms(x);
    const steps = [],
        checks = [],
        seen = new Set();
    let domain = IntervalSet.all();
    const where = (set, l) => tex(sym(x), l) + ' \\in ' + intervalTex(set, l);
    const guard = (a, op, b = N0) => {
        if (isE(a)) return;
        const key = nodeKey(rel(op, a, b));
        if (seen.has(key)) return;
        seen.add(key);
        if (seen.size > 32) throw skip;
        const expr = add(a, neg(b));
        let set;
        if (!hasLog(expr)) set = rationalSet(expr, op, x);
        else {
            const lifted = lift(expr);
            try {
                set = rationalSet(reduce(lifted).rational, op, x);
            } catch (e) {
                if (e !== skip) throw e;
                set = ratio(lifted, op).set;
            }
        }
        domain = domain.intersect(set);
        if (explain && containsVar(a, x)) {
            const condition = rel(op, a, b);
            checks.push({
                rule: 'base-restriction',
                title: msg('solve.inequality.baseCondition'),
                tex: eachLanguage((l) => tex(condition, l) + '\\quad\\Longrightarrow\\quad ' + where(set, l)),
                data: { condition, set },
            });
        }
    };
    // Walk the unmodified expression. In particular, log_b(1), u/u and
    // (log_b u)^0 still require every original argument and base to exist.
    mapNode(node, (n) => {
        if (n.type === 'div') guard(n.den, '!=');
        if (n.type === 'fn') {
            if (!isLog(n)) throw skip;
            const base = logBase(n);
            guard(base, '>');
            guard(base, '!=', N1);
            guard(n.args.at(-1), '>');
        }
        if (n.type === 'pow') {
            if (powVar(n, x)) guard(n.base, '>');
            else {
                const k = numValue(n.exp);
                if (!k?.isInt() || (k.abs().gt(16) && n !== node.lhs && n !== node.rhs)) throw skip;
                if (k.isNeg()) guard(n.base, '!=');
            }
        }
    });
    if (domainOnly) return domain;
    const type = varyingPower(node, x) ? 'exponential' : 'logarithmic';
    const odz = { set: domain, tex: eachLanguage((l) => where(domain, l)), text: msg('solve.inequality.baseDomain') };
    if (explain) steps.push(step({ rule: 'base-domain', title: odz.text, tex: odz.tex, sub: checks, data: { domain } }));
    const finish = (set) => {
        if (explain)
            steps.push(
                step({ rule: 'base-intersection', title: msg('solve.inequality.baseIntersect'), tex: eachLanguage((l) => where(set, l)), data: { set } }),
            );
        return { type, odz, steps, set, approx: false };
    };
    if (domain.isEmpty()) return finish(domain);
    function proof(condition, region, set, name = x) {
        if (!explain || !solveRational || condition.op === '!=' || !containsVar(condition, name)) return [];
        const calc = solveRational(condition, name);
        return calc?.set && !calc.approx && calc.set.intersect(region).equals(set) ? calc.steps : [];
    }
    function solve(condition, region) {
        const set = rationalSet(add(condition.lhs, neg(condition.rhs)), condition.op, x).intersect(region);
        return { set, sub: proof(condition, region, set) };
    }
    const { lhs, rhs, op } = node;
    for (const [power, other, test] of [
        [lhs, rhs, op],
        [rhs, lhs, less[op]],
    ]) {
        if (!powVar(power, x) || !containsVar(power.base, x) || other.type === 'pow') continue;
        const rational = ratParts(other, x);
        if (!rational || rational.N.degree > 16 || rational.L.degree > 16 || !rationalSet(other, '>', x).intersect(domain).isEmpty()) continue;
        const set = ['>', '>=', '!='].includes(test) ? domain : IntervalSet.empty();
        if (explain)
            steps.push(
                step({
                    rule: 'base-positive',
                    title: msg('solve.inequality.powerPositive'),
                    tex: eachLanguage((l) => tex(rel('>', power, N0), l) + '\\quad ' + tex(rel('<=', other, N0), l)),
                    data: { power, other, set },
                }),
            );
        return finish(set);
    }
    // Leave elementary equations to the school-style solver, which
    // displays rejected roots after clearing a single logarithm.
    if (op === '=' && ((isLog(lhs) && numValue(rhs)) || (isLog(rhs) && numValue(lhs)))) return null;
    // An argument proportional to its own base permits a simpler
    // comparison. Work on the original domain, including any holes.
    const pair = baseComparison(node, x);
    let normalized;
    if (pair?.log && (numValue(lhs) || numValue(rhs))) {
        const baseLog = isLog(lhs) ? lhs : rhs;
        const factor = ratParts(div(baseLog.args[1], pair.base), x);
        if (factor && !factor.N.isZero() && factor.N.degree === factor.L.degree) {
            const scale = factor.N.lead.div(factor.L.lead);
            if (scale.isPos() && factor.N.sub(factor.L.scale(scale)).isZero()) {
                const arg = scale.isOne() ? N1 : add(N1, fn('log', pair.base, num(scale)));
                normalized = rel(pair.cmp, arg, baseLog === lhs ? rhs : lhs);
                if (explain)
                    steps.push(
                        step({ rule: 'base-product', title: msg('solve.inequality.sameBaseProduct'), tex: normalized, data: { scale, base: pair.base } }),
                    );
            }
        }
    }
    function solveByBase({ base, left, right, log, cmp }) {
        const sub = [];
        let result = IntervalSet.empty();
        const ordered = cmp !== '=' && cmp !== '!=';
        for (const sign of ['<', '=', '>']) {
            const region = rationalSet(add(base, num(-1)), sign, x).intersect(domain);
            if (region.isEmpty()) continue;
            const condition = sign === '=' ? rel(cmp, N1, N1) : rel(sign === '<' ? less[cmp] : cmp, left, right);
            const { set, sub: proof } = solve(condition, region);
            result = result.union(set);
            if (explain) {
                const test = rel(sign, base, N1);
                sub.push({
                    rule: sign === '=' ? 'base-one' : sign === '<' ? 'base-decreasing' : 'base-increasing',
                    title: msg(sign === '=' ? 'solve.inequality.baseOne' : sign === '<' ? 'solve.inequality.baseBelow' : 'solve.inequality.baseAbove'),
                    text: msg(
                        sign === '='
                            ? 'solve.inequality.equalPowers'
                            : !ordered
                              ? 'solve.inequality.oneToOne'
                              : sign === '<'
                                ? 'solve.inequality.baseReverse'
                                : 'solve.inequality.baseKeep',
                    ),
                    tex: eachLanguage(
                        (l) =>
                            tex(test, l) +
                            '\\quad (' +
                            where(region, l) +
                            ')\\colon\\quad ' +
                            tex(condition, l) +
                            '\\quad\\Longrightarrow\\quad ' +
                            where(set, l),
                    ),
                    data: { test, region, condition, set },
                    sub: proof,
                });
            }
        }
        if (explain)
            steps.push(
                step({
                    rule: 'base-cases',
                    title: msg('solve.inequality.compareBase'),
                    tex: node,
                    text: msg(log ? 'solve.inequality.logCases' : 'solve.inequality.powerCases'),
                    sub,
                    data: { base },
                }),
            );
        return finish(result);
    }
    if (pair && !normalized && !hasLog(pair.left) && !hasLog(pair.right)) {
        try {
            return solveByBase(pair);
        } catch (e) {
            // Clearing a logarithm with an integer threshold can
            // introduce a polynomial that does not factor over Q.
            if (e !== skip || !pair.log) throw e;
        }
    }
    // To compare powers with different bases we take logs only if both
    // sides have already been proved positive throughout the domain.
    function logSide(a) {
        if (a.type === 'mul') return add(a.args.map(logSide));
        if (a.type === 'div') return add(logSide(a.num), neg(logSide(a.den)));
        const power = a.type === 'pow';
        const base = power ? a.base : a;
        if (!isE(base) && !domain.minus(rationalSet(base, '>', x)).isEmpty()) throw skip;
        return power ? mul(lift(a.exp), L(base)) : L(base);
    }
    const residual =
        type === 'exponential'
            ? add(logSide(lhs), neg(logSide(rhs)))
            : normalized
              ? add(lift(normalized.lhs), neg(lift(normalized.rhs)))
              : add(lift(lhs), neg(lift(rhs)));
    const order = normalized?.op ?? op;
    let reduction, solved;
    try {
        reduction = reduce(residual);
        solved = solve(rel(order, reduction.rational, N0), domain);
    } catch (e) {
        if (e !== skip) throw e;
        const { set, values, condition, t, definition, back } = ratio(residual, order);
        if (explain) {
            steps.push(
                step({
                    rule: 'base-substitution',
                    title: msg('solve.inequality.logRatio'),
                    tex: definition,
                    text: msg(type === 'exponential' ? 'solve.inequality.positiveLogs' : 'solve.inequality.changeBase'),
                    data: { definition },
                }),
            );
            steps.push(
                step({
                    rule: 'base-coordinate',
                    title: msg('solve.inequality.solveCoordinate'),
                    tex: eachLanguage((l) => tex(condition, l) + '\\quad\\Longrightarrow\\quad ' + tex(t, l) + ' \\in ' + intervalTex(values, l)),
                    data: { condition, values },
                    sub: proof(condition, IntervalSet.all(), values, t.name),
                }),
            );
            steps.push(
                step({
                    rule: 'base-inverse',
                    title: msg('solve.inequality.undoCoordinate'),
                    tex: eachLanguage((l) => tex(back, l) + '\\quad\\Longrightarrow\\quad ' + where(set, l)),
                    text: msg('solve.inequality.increasingCoordinate'),
                    data: { back, set },
                }),
            );
        }
        return finish(set.intersect(domain));
    }
    const { rational, combined, factored, proofs } = reduction;
    const condition = rel(order, rational, N0);
    const { set, sub } = solved;
    if (explain) {
        steps.push(
            step({
                rule: 'base-log-rewrite',
                title: msg(type === 'exponential' ? 'solve.inequality.powerLog' : 'solve.inequality.commonLog'),
                tex: rel(order, combined, N0),
                text: msg(type === 'exponential' ? 'solve.inequality.positiveLogs' : 'solve.inequality.changeBase'),
            }),
        );
        if (!nodeEquals(factored, combined))
            steps.push(step({ rule: 'base-factorization', title: msg('solve.inequality.baseFactorization'), tex: rel(order, factored, N0) }));
        steps.push(
            step({
                rule: 'base-signs',
                title: msg('solve.inequality.signMethod'),
                tex: condition,
                text: msg('solve.inequality.signPrinciple'),
                data: { condition },
                sub: proofs.map(({ form, result }) => ({
                    rule: 'base-factor',
                    title: msg('solve.inequality.logFactor'),
                    tex: eachLanguage(
                        (l) => '\\operatorname{sgn}\\!\\left(' + tex(form, l) + '\\right)=\\operatorname{sgn}\\!\\left(' + tex(result, l) + '\\right)',
                    ),
                    data: { form, result },
                })),
            }),
        );
        if (sub.length)
            steps.push(
                step({ rule: 'base-rational', title: msg(op === '=' ? 'solve.inequality.solveEquality' : 'solve.inequality.solveSign'), tex: condition, sub }),
            );
    }
    return finish(set);
}

function attempt(node, x, domain, explain, solveRational) {
    try {
        return analyze(node, x, domain, explain, solveRational);
    } catch (e) {
        if (e === skip || e instanceof MathError || e instanceof RangeError) return null;
        throw e;
    }
}
export const orderDomain = (node, x) => attempt(node, x, true, false);
export const logOrder = (node, x, explain, solveRational) => attempt(node, x, false, explain, solveRational);
