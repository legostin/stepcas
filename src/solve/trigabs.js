// solve/trigabs — resolve absolute values before comparing periodic sets.
import { add, div, freeVars, neg, nodeSome, nodeSize, rel, sym } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { arcAnswer, combineArcs, constantArcs, reduceArcs } from './arcs.js';
import { N0, TMP, linearIn, orTex, outermost, replaceNode, simpOr, tex } from './common.js';
import { radicalSign } from './surd.js';

const reverse = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '=': '=', '!=': '!=' };
const absolute = (n) => n.type === 'fn' && n.name === 'abs';

// Collect terms only across operations that preserve the whole domain of
// the placeholder. In particular U^(-1) U² and U²/U both exclude U = 0.
function affine(n) {
    if (!freeVars(n).length) return radicalSign(n) !== null;
    if (n.type === 'sym') return n.name === TMP;
    if (n.type === 'neg') return affine(n.arg);
    if (n.type === 'add') return n.args.every(affine);
    if (n.type === 'mul') return n.args.filter((a) => freeVars(a).length).length === 1 && n.args.every(affine);
    if (n.type === 'div') return !!radicalSign(n.den) && affine(n.num);
    return false;
}

// Only isolate a scaled absolute value if the rest consists entirely of
// constants. Never simplify a variable denominator or a variable factor away.
function isolate(node, v) {
    const { lhs, rhs, op } = node;
    if (absolute(lhs)) return node;
    if (absolute(rhs)) return rel(reverse[op], rhs, lhs);
    const terms = outermost(node, absolute);
    if (terms.length !== 1) return null;
    const expr = replaceNode(add(lhs, neg(rhs)), terms[0], sym(TMP));
    if (!affine(expr)) return null;
    const line = linearIn(expr, TMP, v);
    const sign = line && radicalSign(line.alpha);
    if (!sign || radicalSign(line.beta) === null) return null;
    return rel(sign > 0 ? op : reverse[op], terms[0], simpOr(div(neg(line.beta), line.alpha)));
}

// Each inner list is an intersection, the outer list a union. Keep both
// expressions in every branch so even tautologies exclude the original poles.
function split(f, op, right) {
    const two = absolute(right);
    const g = two ? right.args[0] : right;
    const sign = !two && !freeVars(g).length ? radicalSign(g) : null;
    const opposite = sign === null ? neg(g) : simpOr(neg(g));
    const one = rel(op, f, g);
    if (op === '=' || op === '!=') {
        if (sign === 0) return ['zero', [[one]]];
        if (two || sign === 1) {
            const other = rel(op, f, opposite);
            return op === '=' ? ['either', [[one], [other]]] : ['neither', [[one, other]]];
        }
        if (sign === -1 && op === '=') return ['negative', []];
        return [
            'sign',
            [
                [rel('>=', f, N0), one],
                [rel('<', f, N0), rel(op, f, opposite)],
            ],
        ];
    }
    const inside = op === '<' || op === '<=';
    if (two) {
        // The larger magnitude must exceed both the other expression
        // and its negative, or be below both of them.
        const [a, b, cmp] = inside ? [g, f, reverse[op]] : [f, g, op];
        return ['both', [cmp, reverse[cmp]].map((s) => [rel(s, a, b), rel(s, a, neg(b))])];
    }
    const other = rel(reverse[op], f, opposite);
    return inside ? ['inside', [[other, one]]] : ['outside', [[one], [other]]];
}

// A sum or difference needs a separate sign for each absolute value. At
// zero only the nonnegative branch applies. Never drop the sign conditions.
function signGroups(node) {
    const terms = outermost(node, absolute);
    if (!terms.length || terms.length > 2 || terms.some((term) => nodeSome(term.args[0], absolute))) return null;
    let groups = [[node]];
    for (const term of terms) {
        const arg = term.args[0];
        groups = groups.flatMap(([expr, ...guards]) => [
            [replaceNode(expr, term, arg), ...guards, rel('>=', arg, N0)],
            [replaceNode(expr, term, neg(arg)), ...guards, rel('<', arg, N0)],
        ]);
    }
    return groups;
}

export function absoluteCases(node, v, withSteps, solve) {
    if (node.type !== 'rel' || nodeSize(node) > 200) return null;
    const isolated = isolate(node, v);
    const { lhs, rhs, op } = isolated ?? node;
    const simple = isolated && !nodeSome(lhs.args[0], absolute) && !nodeSome(absolute(rhs) ? rhs.args[0] : rhs, absolute);
    const [method, groups] = simple ? split(lhs.args[0], op, rhs) : ['sign', signGroups(node)];
    if (!groups) return null;
    const cases = [];
    for (const group of groups) {
        const parts = group.map((item) => solve(item, v, withSteps));
        if (parts.some((p) => !p)) return null;
        const cycle = combineArcs(
            parts.map((p) => p.cycle),
            'and',
        );
        if (!cycle) return null;
        cases.push({ group, parts, cycle });
    }
    const combined = groups.length
        ? combineArcs(
              cases.map((c) => c.cycle),
              'or',
          )
        : constantArcs(false);
    if (!combined) return null;
    const cycle = reduceArcs(combined);
    const steps = [];
    if (withSteps) {
        const render = (group, l) => group.map((item) => tex(item, l)).join(',\\quad ');
        const reason = {
            zero: 'solve.trigIneq.absZero',
            negative: 'solve.abs.absolute_value_is_never_negative_no',
            either: 'solve.abs.equal_absolute_values_expressions_are_equal',
            neither: 'solve.trigIneq.absNeither',
            sign: 'solve.trigIneq.absSign',
            both: 'solve.trigIneq.absBoth',
            inside: 'solve.trigIneq.absInside',
            outside: 'solve.trigIneq.absOutside',
        }[method];
        steps.push(
            step({
                title: msg('solve.trigIneq.openAbs'),
                rule: 'trig-absolute',
                text: method === 'either' && !absolute(rhs) ? msg('solve.abs.number_at_distance_from_zero_is') : msg(reason),
                tex: eachLanguage(
                    (l) =>
                        tex(isolated ?? node, l) +
                        (groups.length && groups.length <= 2
                            ? '\\quad\\Longleftrightarrow\\quad ' + groups.map((g) => render(g, l)).join(' ' + orTex(l) + ' ')
                            : ''),
                ),
                sub: cases.map(({ group, parts, cycle }) =>
                    step({
                        title: msg(group.length > 1 ? 'solve.inequality.intersect' : 'solve.trigIneq.condition'),
                        rule: 'trig-absolute-case',
                        tex: eachLanguage((l) => render(group, l) + '\\quad\\Rightarrow\\quad ' + arcAnswer(cycle, v).tex[l]),
                        sub: parts.flatMap((p) => p.steps),
                    }),
                ),
            }),
        );
        if (cases.length > 1) steps.push(step({ title: msg('solve.trigIneq.absUnion'), rule: 'trig-absolute-union', tex: arcAnswer(cycle, v).tex }));
    }
    return { cycle, steps };
}
