// solve/triplesteps — Present each reversible reduction before checking the original equations.
import { add, div, mul, neg, num, pow, rel, substitute, sym } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg, notation } from '../i18n/index.js';
import { N0, simpOr, tex, texB } from './common.js';
import { solveEquation } from './equation.js';
import { eliminationSteps } from './elimination.js';

const tell = (key, params) => msg(`solve.triples.${key}`, params);
const lines = (render) => eachLanguage((l) => '\\begin{aligned} &' + render(l).join('\\\\ &') + '\\end{aligned}');
const eq = (a, b) => rel('=', a, b);
const values = (v, options, l) =>
    tex(sym(v), l) + (options.length === 1 ? ' = ' + tex(options[0], l) : ' \\in \\{' + options.map((n) => tex(n, l)).join(notation(l).listTex) + '\\}');

function symmetricSteps({ vars, name, values: constants, labels, polynomial, roots, options }, squared = false, reduced = false) {
    const [x, y, z] = vars.map((v) => (squared ? pow(sym(v), 2) : sym(v))),
        t = sym(name);
    const { S, P, Q, squares, cubes } = constants;
    const { S: sum, P: pairs, Q: product } = labels;
    const definitions = [
        ['S', add(x, y, z), S],
        ['P', add(mul(x, y), mul(x, z), mul(y, z)), P],
        ['Q', mul(x, y, z), Q],
    ];
    const steps = [];
    if (!reduced)
        steps.push(
            step({
                rule: 'triple-sums',
                title: tell('sums'),
                data: { constants, labels },
                tex: lines((l) =>
                    definitions.map(([key, expr, value]) => {
                        const identity =
                            key === 'P' && squares
                                ? '\\frac{' + sum + '^2 - (' + tex(num(squares), l) + ')}{2} = '
                                : key === 'Q' && cubes
                                  ? '\\frac{' + tex(num(cubes), l) + ' - ' + sum + '^3 + 3 ' + sum + ' ' + pairs + '}{3} = '
                                  : '';
                        return labels[key] + ' = ' + tex(expr, l) + ' = ' + identity + tex(num(value), l);
                    }),
                ),
                text: squares || cubes ? tell('newton', labels) : tell('readSums'),
            }),
        );
    const cubic = eq(polynomial.toNode(name), N0);
    steps.push(
        step({
            rule: 'triple-cubic',
            title: tell('cubic'),
            data: { equation: cubic },
            text: tell('vieta'),
            tex: lines((l) => [
                tex(mul(...[x, y, z].map((n) => add(t, neg(n)))), l) + ' = ' + tex(t, l) + '^3-' + sum + tex(t, l) + '^2+' + pairs + tex(t, l) + '-' + product,
                tex(cubic, l),
            ]),
        }),
    );
    if (!roots.length) {
        steps.push(
            step({
                rule: 'triple-nonreal',
                title: tell('nonreal'),
                text: tell('conjugates'),
                tex: lines((l) => [
                    '\\Delta=' + 'S^2P^2-4P^3-4S^3Q-27Q^2+18SPQ'.replace(/[SPQ]/g, (key) => labels[key]),
                    '\\Delta = ' + tex(num(polynomial.discriminant()), l) + ' < 0',
                ]),
            }),
        );
        return steps;
    }
    const solved = solveEquation(cubic, name, { steps: true });
    steps.push(
        step({
            rule: 'triple-orders',
            title: tell('orders'),
            text: tell('multiplicity'),
            tex: eachLanguage((l) => tex(eq(mul(...roots.map((n) => simpOr(add(t, neg(n))))), N0), l)),
            sub: solved.kind === 'roots' && !solved.numeric ? solved.steps.slice(0, -1) : undefined,
        }),
    );
    if (squared) {
        const axis = ['u', 'v', 'w', 'r', 's'].find((v) => !vars.includes(v) && v !== name);
        steps.push(
            step({
                rule: 'triple-sign-orders',
                title: tell('undoSquares'),
                text: tell(options.some((o) => !o.length) ? 'negativeSquare' : 'independentSigns'),
                tex: lines((l) =>
                    roots.map(
                        (root, i) =>
                            axis +
                            '^2=' +
                            name +
                            '_{' +
                            (i + 1) +
                            '}=' +
                            tex(root, l) +
                            '\\quad\\Longrightarrow\\quad ' +
                            (options[i].length ? values(axis, options[i], l) : axis + '\\in\\varnothing'),
                    ),
                ),
            }),
        );
    }
    return steps;
}

function definitionsStep({ definitions }, key) {
    return step({ rule: 'triple-variables', title: tell(key), data: { definitions }, tex: lines((l) => definitions.map((n) => tex(n, l))) });
}
function linearSteps({ equations, names }, linear) {
    const result = linear(equations, names, { method: 'gauss' });
    return step({
        rule: 'triple-auxiliary',
        title: tell('linear'),
        data: { equations },
        tex: lines((l) => equations.map((n) => tex(n, l))),
        sub: result.steps.slice(0, -1),
    });
}

function expandedSteps({ reduction, variants, vars, labels }, linear) {
    const { equations, plan, squared, degree } = reduction;
    const steps = [definitionsStep(reduction, squared ? 'squareSums' : 'sums')];
    if (degree >= 2) {
        const { S, P, Q } = labels;
        const row = ['p_1=' + S, 'p_2=' + S + '^2-2' + P];
        if (degree >= 3) row.push('p_3=' + S + 'p_2-' + P + 'p_1+3' + Q);
        if (degree === 4) row.push('p_4=' + S + 'p_3-' + P + 'p_2+' + Q + 'p_1');
        if (degree > 4) row.push('p_k=' + S + 'p_{k-1}-' + P + 'p_{k-2}+' + Q + 'p_{k-3},\\quad 4\\le k\\le ' + degree);
        steps.push(
            step({
                rule: 'triple-recurrence',
                title: tell('sumPowers'),
                text: tell('recurrence'),
                tex: lines((l) => ['p_k=' + tex(add(...vars.map((v) => pow(sym(v), squared ? mul(2, sym('k')) : sym('k')))), l), ...row]),
            }),
        );
    }
    const sub = plan.method === 'linear' ? [linearSteps(reduction, linear)] : reductionSteps(plan, linear);
    steps.push(step({ rule: 'triple-invariants', title: tell('reduceSums'), data: { equations }, tex: lines((l) => equations.map((n) => tex(n, l))), sub }));
    for (const variant of variants) {
        const entries = Object.entries(labels).map(([k, v]) => eq(sym(v), num(variant.values[k])));
        steps.push(step({ rule: 'triple-coefficients', title: tell('chooseCubic'), tex: eachLanguage((l) => entries.map((n) => tex(n, l)).join(',\\quad ')) }));
        steps.push(...symmetricSteps({ ...variant, vars }, squared, true));
    }
    return steps;
}

function powerSteps({ axes, equations, options, values: result }, linear) {
    const reduced = linear(
        equations,
        axes.map((a) => a.name),
        { method: 'gauss' },
    );
    const steps = [
        step({
            rule: 'triple-powers',
            title: tell('powers'),
            text: tell('independent'),
            tex: lines((l) => axes.filter((a) => a.degree > 1).map((a) => tex(eq(sym(a.name), a.expression), l))),
        }),
        step({
            rule: 'triple-linear',
            title: tell('linear'),
            tex: lines((l) => {
                const resultLines = equations.map((n) => tex(n, l));
                if (result) resultLines.push(axes.map((a, i) => tex(eq(sym(a.name), result[i]), l)).join(',\\quad '));
                return resultLines;
            }),
            sub: reduced.steps.slice(0, -1),
        }),
    ];
    if (!options) return steps;
    steps.push(
        step({
            rule: 'triple-signs',
            title: tell('restore'),
            text: tell(options.some((a) => !a.length) ? 'impossible' : 'signs'),
            tex: lines((l) => axes.map((a, i) => tex(eq(a.expression, result[i]), l) + '\\quad\\Longrightarrow\\quad ' + values(a.v, options[i], l))),
        }),
    );
    return steps;
}

function productSteps({ vars, products, square, pairs, contradiction }) {
    if (contradiction) return [step({ rule: 'triple-contradiction', title: tell('zeroProduct'), text: tell('incompatible') })];
    const [x, y, z] = vars.map(sym);
    const [a, b, c] = products.map(num);
    const steps = [
        step({
            rule: 'triple-products',
            title: tell('products', { v: vars[0] }),
            text: tell('nonzero'),
            tex: eachLanguage(
                (l) =>
                    tex(pow(x, 2), l) +
                    ' = ' +
                    tex(div(mul(mul(x, y), mul(x, z)), mul(y, z)), l) +
                    ' = ' +
                    tex(div(mul(a, b), c), l) +
                    ' = ' +
                    tex(num(square), l),
            ),
        }),
    ];
    if (!pairs.length) steps.push(step({ rule: 'triple-negative', title: tell('impossible'), tex: rel('<', num(square), N0) }));
    else
        steps.push(
            step({
                rule: 'triple-linked-signs',
                title: tell('linked'),
                text: tell('oneSign'),
                tex: lines((l) => [
                    values(
                        vars[0],
                        pairs.map((p) => p[vars[0]]),
                        l,
                    ),
                    tex(eq(y, div(a, x)), l) + ',\\qquad ' + tex(eq(z, div(b, x)), l),
                ]),
            }),
        );
    return steps;
}

function reduceSteps({ method, vars, v, index, difference, branches, original }) {
    const steps = [];
    if (difference)
        steps.push(
            step({
                rule: 'triple-difference',
                title: tell('difference', { i: index + 1, j: difference.j + 1 }),
                tex: eachLanguage(
                    (l) =>
                        '(' +
                        (index + 1) +
                        ') - \\left(' +
                        tex(num(difference.factor), l) +
                        '\\right)\\cdot (' +
                        (difference.j + 1) +
                        '):\\quad ' +
                        tex(eq(difference.expr, N0), l),
                ),
            }),
        );
    if (method === 'split') {
        const solved = solveEquation(original[index], v, { steps: true });
        steps.push(
            step({
                rule: 'triple-split',
                title: tell('split', { i: index + 1 }),
                tex: eachLanguage((l) =>
                    values(
                        v,
                        branches.map((b) => b.value),
                        l,
                    ),
                ),
                sub: solved.steps.slice(0, -1),
            }),
        );
    } else steps.push(step({ rule: 'triple-isolate', title: tell('isolate', { v, i: index + 1 }), tex: eq(sym(v), branches[0].value) }));
    for (const { value, rows, reduced, pairs } of branches) {
        steps.push(
            step({
                rule: 'triple-reduce',
                title: tell('reduce', { change: texB(eq(sym(v), value)) }),
                tex: lines((l) => rows.map((n) => tex(n, l))),
                sub: eliminationSteps(reduced),
            }),
        );
        if (!pairs.length) {
            steps.push(step({ rule: 'triple-reject', title: tell('empty') }));
            continue;
        }
        const rest = vars.filter((w) => w !== v);
        steps.push(
            step({
                rule: 'triple-back',
                title: tell('back', { v }),
                tex: lines((l) =>
                    pairs.map((p) => {
                        const inputs = rest.map((w) => tex(eq(sym(w), p[w]), l)).join(',\\ ');
                        const n = substitute(value, p);
                        const right = tex(n, l) === tex(p[v], l) ? '' : ' = ' + tex(p[v], l);
                        return inputs + '\\quad\\Longrightarrow\\quad ' + tex(eq(sym(v), n), l) + right;
                    }),
                ),
            }),
        );
    }
    return steps;
}

function reductionSteps(plan, linear) {
    if (plan.reduction) return expandedSteps(plan, linear);
    if (plan.productSystem) {
        const reduced = plan.productSystem;
        const steps = [definitionsStep(reduced, 'threeProducts'), linearSteps(reduced, linear)];
        if (plan.products) {
            steps.push(
                step({
                    rule: 'triple-found-products',
                    title: tell('knownProducts'),
                    tex: lines((l) => reduced.definitions.map((n, i) => tex(eq(n.rhs, num(plan.products[i])), l))),
                }),
            );
            steps.push(...productSteps(plan));
        }
        return steps;
    }
    if (plan.method === 'symmetric') return symmetricSteps(plan);
    if (plan.method === 'powers') return powerSteps(plan, linear);
    if (plan.method === 'products') return productSteps(plan);
    return reduceSteps(plan);
}

export function tripleSteps(plan, linear) {
    const steps = reductionSteps(plan, linear);
    if (plan.restrictions.length)
        steps.unshift(
            step({
                rule: 'triple-domain',
                title: msg('solve.systems.recordDomain'),
                text: msg('solve.systems.keepDomain'),
                tex: lines((l) => plan.restrictions.map((g) => tex(g, l))),
            }),
            step({ rule: 'triple-clear', title: msg('solve.systems.clearDenominators'), tex: lines((l) => plan.original.map((n) => tex(n, l))) }),
        );
    if (plan.excluded.length)
        steps.push(
            step({
                rule: 'triple-exclude',
                title: tell('exclude'),
                tex: lines((l) =>
                    plan.excluded.map(({ point, guard }) => {
                        const tuple = plan.vars.map((v) => tex(point[v], l)).join(notation(l).listTex);
                        return (
                            '\\left(' +
                            tuple +
                            '\\right)\\quad ' +
                            tex(guard, l) +
                            '\\quad\\Longrightarrow\\quad ' +
                            tex(substitute(guard, point), l) +
                            '\\quad\\times'
                        );
                    }),
                ),
            }),
        );
    return steps;
}
