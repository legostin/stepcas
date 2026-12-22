// solve/elimination — explain exact elimination and the matching of coordinates in polynomial systems.

import { Poly } from '../core/poly.js';
import { add, div, mapNode, mul, neg, nodeEquals, num, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg, notation } from '../i18n/index.js';
import { approxOf, simpOr, tex, texB } from './common.js';
import { baseNode } from './exponential.js';
import { solveEquation } from './equation.js';
import { rootsTex } from './roots.js';

const aligned = (lines) => '\\begin{aligned}' + lines.map((line) => '&' + line).join(' \\\\ ') + '\\end{aligned}';
const product = (a, b) => simpOr(mul(a, b));
const square = (a) => pow(a, num(2));

// Show the actual equation operation even when a multiple is required.
function combination(a, b, x, l) {
    const term = (p, i) => {
        if (p.isZero()) return '';
        const sign = p.lead.isNeg() ? '-' : i === 2 && !a.isZero() ? '+' : '';
        const q = p.lead.isNeg() ? p.neg() : p;
        const k = q.degree ? '\\left(' + q.toTex(x, l) + '\\right)' : q.lead.isOne() ? '' : q.toTex(x, l);
        return sign + k + '(' + i + ')';
    };
    return term(a, 1) + term(b, 2);
}

function eliminate({ x, y, polynomial: p, linear, quadratic }, nodes) {
    const result = rel('=', p.toNode(x), num(0));
    const title = msg('solve.systems.eliminate', { y });
    if (linear) {
        const { c, d, index, degree } = linear;
        const variable = linear.square ? square(sym(y)) : sym(y);
        const D = d.toNode(x);
        const C = c.neg().toNode(x);
        if (!d.degree) {
            const value = simpOr(div(C, D));
            if (linear.square) {
                const next = mapNode(nodes[1 - index], (n) => {
                    if (n.type !== 'pow' || !nodeEquals(n.base, sym(y))) return;
                    const k = numValue(n.exp);
                    if (k?.eq(2)) return value;
                    if (k?.eq(4)) return square(value);
                });
                return step({
                    title,
                    text: msg('solve.systems.replacePower', { power: texB(variable), first: index + 1, second: 2 - index }),
                    tex: eachLanguage((l) => aligned([tex(rel('=', variable, value), l), tex(next, l), tex(result, l)])),
                });
            }
            return step({
                title,
                text: msg('solve.systems.replace', { first: index + 1, second: 2 - index }),
                tex: eachLanguage((l) => aligned([tex(rel('=', sym(y), value), l), tex(substitute(nodes[1 - index], { [y]: value }), l), tex(result, l)])),
            });
        }
        // d may vanish. The polynomial is necessary and may introduce extra roots.
        const factor = degree === 1 ? D : pow(D, num(degree));
        const dy = product(D, variable);
        const scaled = linear.other.flatMap((coefficient, i) => {
            if (coefficient.isZero()) return [];
            const q = coefficient.mul(d.pow(degree - i)).toNode(x);
            if (i === 0) return q.type === 'add' ? q.args : [q];
            const power = i === 1 ? dy : pow(dy, num(i));
            return [coefficient.degree === 0 && coefficient.lead.isOne() && i === degree ? power : mul(q, power)];
        });
        const expanded = rel('=', add(scaled), num(0));
        return step({
            title,
            text: msg('solve.systems.clear', { first: index + 1, second: 2 - index, factor: texB(factor) }),
            tex: eachLanguage((l) => aligned([tex(rel('=', dy, C), l), tex(expanded, l), tex(result, l)])),
        });
    }
    const { a, b, m21, m20, m10 } = quadratic;
    if (m21.isZero()) {
        const sign = p.lead.sign();
        const q = p.scale(sign);
        const rhs = q.coeff(0).neg();
        const lhs = q.sub(Poly.monomial(q.coeff(0), 0));
        return step({
            title,
            text: msg('solve.systems.combineOriginal'),
            tex: eachLanguage(
                (l) => combination(b[2].scale(-sign), a[2].scale(sign), x, l) + '\\quad\\Longrightarrow\\quad ' + tex(rel('=', lhs.toNode(x), num(rhs)), l),
            ),
        });
    }
    const D = m21.toNode(x);
    const C = m20.neg().toNode(x);
    const B = m10.toNode(x);
    return step({
        title,
        text: msg('solve.systems.cancelPowers', { y }),
        tex: eachLanguage((l) =>
            aligned([
                combination(b[2].neg(), a[2], x, l) + '\\quad\\Rightarrow\\quad ' + tex(rel('=', product(D, sym(y)), C), l),
                combination(b[1], a[1].neg(), x, l) + '\\quad\\Rightarrow\\quad ' + tex(rel('=', product(D, square(sym(y))), B), l),
                tex(rel('=', square(C), mul(D, B)), l),
                tex(result, l),
            ]),
        ),
    });
}

// A substitution may leave irrational coefficients. Show the completed
// square and its sign, including the branches with no real continuation.
function solveBranch(y, branch, title) {
    if (branch.polynomial) {
        const sub = solveAxis({ x: y, values: branch.values, polynomial: branch.polynomial });
        return step({ title, tex: branch.equation, sub: [sub] });
    }
    const { equation, center, radicand, sign, values, contradiction } = branch;
    let text;
    if (contradiction) text = msg('solve.systems.inconsistentBranch');
    else if (sign < 0) text = msg('solve.systems.negativeSquare');
    else if (sign === 0) text = msg('solve.systems.zeroSquare');
    else if (sign > 0) text = msg('solve.systems.positiveSquare');
    return step({
        title,
        text,
        tex: eachLanguage((l) => {
            const lines = [tex(equation, l)];
            if (contradiction) lines.push(tex(contradiction, l) + '\\ne 0');
            if (radicand) {
                const base = simpOr(add(sym(y), neg(center)));
                const condition = tex(rel('=', square(base), radicand), l);
                const comparison = sign < 0 ? ' < 0' : sign > 0 ? ' > 0' : '';
                if (condition === lines[0]) lines.pop();
                lines.push(condition + comparison);
            }
            for (const [i, node] of values.entries()) lines.push(rootsTex([{ node }], values.length === 1 ? y : y + '_{' + (i + 1) + '}', l));
            return aligned(lines);
        }),
    });
}

function highSteps({ factors, empty }, polynomial, x) {
    const signs = (row) => row.map((s) => (s < 0 ? '-' : '+')).join('\\,');
    const product = mul(factors.map(({ poly, mult }) => (mult > 1 ? pow(poly.toNode(x), mult) : poly.toNode(x))));
    return [
        step({
            rule: 'system-factor-projection',
            title: msg('solve.systems.factorProjection'),
            tex: eachLanguage((l) => aligned([tex(rel('=', polynomial.toNode(x), num(0)), l), tex(rel('=', product, num(0)), l)])),
        }),
        ...empty.map(({ factor, count, left, right }) =>
            step({
                rule: 'system-sturm',
                title: msg('solve.systems.noRealFactor'),
                text: msg('solve.systems.sturmCount', { count }),
                data: { left, right, count },
                tex: eachLanguage((l) =>
                    aligned([
                        '-\\infty\\colon\\quad (' + signs(left) + '),\\quad V(-\\infty)=' + count,
                        '+\\infty\\colon\\quad (' + signs(right) + '),\\quad V(+\\infty)=' + count,
                        'V(-\\infty)-V(+\\infty)=' + count + '-' + count + '=0',
                        tex(factor.toNode(x), l) + '\\ne 0\\quad ( ' + x + '\\in\\mathbb{R} )',
                    ]),
                ),
            }),
        ),
    ];
}

function solveAxis({ x, values, polynomial, local, high }) {
    if (local) return solveBranch(x, local, msg('solve.systems.solve_for', { vk: x }));
    // Only use the equation solver for a worked derivation. The certificate determines the roots.
    const roots = values.map((node) => ({ node, approx: approxOf(node) })).sort((a, b) => a.approx - b.approx);
    const worked = !high && polynomial && solveEquation(rel('=', polynomial.toNode(x), num(0)), x);
    const exact =
        worked &&
        (worked.kind === 'none' ? !roots.length : worked.kind === 'roots' && worked.roots.length === roots.length && worked.roots.every((r) => !r.approxOnly));
    return step({
        title: msg('solve.systems.solve_for', { vk: x }),
        tex: eachLanguage((l) => rootsTex(roots, x, l)),
        sub: high ? highSteps(high, polynomial, x) : exact ? worked.steps.slice(0, -1) : [],
    });
}

function radicalSteps(steps, plans, coupled) {
    if (coupled) {
        const { isolated, weights, det } = coupled;
        steps.push(
            step({
                title: msg('solve.systems.combineRadicals'),
                text: msg('solve.systems.treatAsUnknowns'),
                tex: eachLanguage((l) =>
                    aligned(
                        isolated.map((equation, i) => {
                            const [a, b] = weights[i].map((q) => new Poly([q.div(det)]));
                            return combination(a, b, 'x', l) + '\\quad\\Rightarrow\\quad ' + tex(equation, l);
                        }),
                    ),
                ),
            }),
        );
    }
    for (const { original, domains, stages, equation, index } of plans) {
        const n = index + 1;
        if (domains.length)
            steps.push(
                step({
                    title: msg('solve.systems.rootDomain', { n }),
                    text: msg('solve.systems.beforeSquaring'),
                    tex: eachLanguage((l) => domains.map((g) => tex(g, l)).join(notation(l).listWideTex)),
                }),
            );
        if (!stages.length) {
            steps.push(step({ title: msg('solve.systems.simplifyRadicals', { n }), tex: equation }));
            continue;
        }
        let previous = original;
        for (const stage of stages) {
            const { isolated, guard, absolute, variable, product, equation } = stage;
            if (!nodeEquals(previous, isolated))
                steps.push(
                    step({
                        title: msg('solve.systems.isolateRadical', { n }),
                        text: msg('solve.systems.separateTerms'),
                        tex: eachLanguage((l) => aligned([tex(previous, l), tex(isolated, l)])),
                    }),
                );
            const text = variable
                ? msg('solve.systems.keepFactor')
                : product
                  ? msg('solve.systems.rootProduct')
                  : absolute
                    ? msg('solve.systems.absoluteSign')
                    : msg('solve.systems.rootSign');
            steps.push(
                step({
                    title: msg('solve.systems.squareWithSign', { n }),
                    text,
                    tex: eachLanguage((l) => aligned([tex(isolated, l), tex(equation, l) + notation(l).listWideTex + tex(guard, l)])),
                }),
            );
            previous = equation;
        }
    }
}

function powerSteps({ axes, changes, equations, reduced, cases }) {
    const odd = axes.some((a) => a.degree > 1 && a.degree % 2 === 1);
    const even = axes.some((a) => a.degree % 2 === 0);
    const definitions = axes.filter((a) => a.degree > 1).map((a) => rel('=', sym(a.name), a.expression));
    const steps = [
        step({
            title: msg(odd ? 'solve.systems.replacePowers' : 'solve.systems.evenPowers'),
            rule: 'system-powers',
            text: msg(odd ? 'solve.systems.oddRange' : 'solve.systems.evenRange'),
            tex: eachLanguage((l) => aligned(definitions.map((d) => tex(d, l) + (axes.find((a) => a.name === d.lhs.name).degree % 2 === 0 ? '\\ge 0' : '')))),
            data: { definitions },
        }),
    ];
    for (const [index, change] of changes.entries()) {
        if (!change.isolated) continue;
        const { isolated, exponent, equation } = change;
        steps.push(
            step({
                title: msg('solve.systems.raisePower', { index: index + 1, exponent }),
                rule: 'system-power-condition',
                text: msg('solve.systems.restoreSigns'),
                tex: eachLanguage((l) => tex(isolated, l) + '\\quad\\Longrightarrow\\quad ' + tex(equation, l)),
            }),
        );
    }
    const coordinates = (pair, l) => axes.map(({ name }) => tex(rel('=', sym(name), pair[name]), l)).join(',\\quad ');
    steps.push(
        step({
            title: msg('solve.systems.solveReduced'),
            rule: 'system-power-reduction',
            tex: eachLanguage((l) => aligned(equations.map((eq) => tex(eq, l)))),
            sub: eliminationSteps({ ...reduced, equations }),
        }),
    );
    if (!cases.length) {
        steps.push(step({ title: msg('solve.systems.noPowerPairs'), rule: 'system-power-empty', tex: '\\varnothing' }));
        return steps;
    }
    for (const { values, options, kept } of cases) {
        const invalid = options.findIndex((o) => !o.length);
        const description =
            invalid >= 0
                ? 'solve.systems.powerNegative'
                : !even
                  ? 'solve.systems.oddSingle'
                  : axes.some((a, i) => a.degree % 2 === 0 && options[i].length === 1)
                    ? 'solve.systems.powerZero'
                    : 'solve.systems.powerBoth';
        steps.push(
            step({
                title: msg('solve.systems.restorePowerPair', { pair: (l) => coordinates(values, l) }),
                rule: invalid >= 0 ? 'system-power-excluded' : 'system-power-back',
                text: msg(description),
                tex: eachLanguage((l) => {
                    if (invalid >= 0) return tex(rel('=', axes[invalid].expression, values[axes[invalid].name]), l) + '<0';
                    const lines = axes.map(({ v, expression, name }, i) => {
                        const roots = options[i].map((n) => tex(n, l));
                        const output = tex(sym(v), l) + (roots.length === 1 ? ' = ' + roots[0] : ' \\in \\{' + roots.join(notation(l).listTex) + '\\}');
                        return axes[i].degree === 1 ? output : tex(rel('=', expression, values[name]), l) + '\\quad\\Rightarrow\\quad ' + output;
                    });
                    return aligned(lines);
                }),
                data: { values, options, kept },
            }),
        );
    }
    return steps;
}

function symmetricSteps({ definitions, variables, sign, u, v, t, identities, equations, reduced, oriented, cases }) {
    const [x, y] = variables.map((n) => sym(n));
    const second = sign === 1 ? y : neg(y);
    const quadratic = rel('=', add(square(t), neg(mul(u, t)), sign === 1 ? v : neg(v)), num(0));
    const steps = [
        step({
            rule: 'system-symmetric',
            title: msg(sign === 1 ? 'solve.systems.sumProduct' : 'solve.systems.differenceProduct'),
            tex: eachLanguage((l) => aligned(definitions.map((n) => tex(n, l)))),
            text: msg('solve.systems.vietaFormula', { a: texB(x), b: texB(second), quadratic: texB(quadratic) }),
            data: { definitions, quadratic },
        }),
    ];
    if (oriented)
        steps.push(
            step({
                rule: 'system-orientation',
                title: msg('solve.systems.orientation', { index: oriented.index + 1 }),
                text: msg('solve.systems.checkOrder'),
                tex: eachLanguage((l) => aligned([tex(oriented.original, l), tex(oriented.product, l)])),
            }),
        );
    if (identities.length)
        steps.push(
            step({
                rule: 'system-power-sums',
                title: msg('solve.systems.powerSums'),
                tex: eachLanguage((l) => aligned(identities.map((n) => tex(n, l)))),
                text: msg('solve.systems.newtonSum', { a: texB(x), b: texB(second), sum: texB(u), product: texB(sign === 1 ? v : neg(v)) }),
                data: { identities },
            }),
        );
    steps.push(
        step({
            rule: 'system-symmetric-reduction',
            title: msg('solve.systems.solveReduced'),
            tex: eachLanguage((l) => aligned(equations.map((n) => tex(n, l)))),
            data: { equations },
            sub: eliminationSteps(reduced),
        }),
    );
    for (const c of cases) {
        const { values, sum, product, discriminant, direction, polynomial, roots, kept } = c;
        const point = (l) => [u, v].map((n) => tex(rel('=', n, values[n.name]), l)).join(notation(l).listWideTex);
        const verdict = direction < 0 ? 'solve.systems.vietaNegative' : direction === 0 ? 'solve.systems.vietaZero' : 'solve.systems.vietaBoth';
        steps.push(
            step({
                rule: direction < 0 ? 'system-vieta-excluded' : 'system-vieta',
                title: msg('solve.systems.inverseCoordinates', { point }),
                text: msg(verdict, { a: texB(x), b: texB(second) }),
                tex: eachLanguage((l) => {
                    const d = tex(add(square(sum), neg(mul(num(4), product))), l);
                    const lines = [tex(polynomial, l), 'D = ' + d + ' = ' + tex(discriminant, l) + (direction < 0 ? ' < 0' : '')];
                    if (direction === 0) lines.push(tex(t, l) + ' = \\frac{' + tex(sum, l) + '}{2} = ' + tex(roots[0], l));
                    if (direction > 0) {
                        for (const [i, root] of roots.entries()) {
                            const numerator = tex(sum, l) + (i === 0 ? ' - ' : ' + ') + '\\sqrt{' + tex(discriminant, l) + '}';
                            lines.push(tex(t, l) + '_{' + (i + 1) + '} = \\frac{' + numerator + '}{2} = ' + tex(root, l));
                        }
                    }
                    for (const p of kept) lines.push(variables.map((n) => tex(rel('=', sym(n), p[n]), l)).join(notation(l).listWideTex));
                    return aligned(lines);
                }),
                data: c,
            }),
        );
    }
    return steps;
}

function coordinateSteps({ active, equations, reduced, restored, rewrites }) {
    // Show why, for instance, 2^(x+y) turns into uv before eliminating v.
    const definitions = Object.fromEntries(active.map((a) => [a.name, a.expression]));
    const rules = rewrites.map(({ original, value }) => {
        const intermediate = substitute(value, definitions);
        const join = original.type === 'rel' ? '\\quad\\Longleftrightarrow\\quad ' : ' = ';
        return step({
            title: msg('solve.systems.coordinateRewrite'),
            tex: eachLanguage((l) => [...new Set([original, intermediate, value].map((n) => tex(n, l)))].join(join)),
        });
    });
    const steps = [
        step({
            rule: 'coordinate-substitution',
            data: { definitions: active.map((a) => rel('=', sym(a.name), a.expression)), conditions: active.map((a) => a.guard) },
            title: msg('solve.systems.coordinates'),
            text: msg(
                active.every((a) => a.kind === 'power')
                    ? 'solve.systems.expRange'
                    : active.every((a) => a.kind === 'log')
                      ? 'solve.systems.logRange'
                      : 'solve.systems.coordinateDomain',
            ),
            tex: eachLanguage((l) => aligned(active.map((a) => tex(rel('=', sym(a.name), a.expression), l) + '\\qquad ' + tex(a.guard, l)))),
        }),
        step({
            rule: 'coordinate-system',
            data: { equations },
            sub: rules,
            title: msg('solve.systems.coordinateRows'),
            tex: eachLanguage((l) => aligned(equations.map((n, i) => '(' + (i + 1) + ')\\quad ' + tex(n, l)))),
        }),
        ...eliminationSteps(reduced),
    ];
    for (const { point, pair } of restored) {
        steps.push(
            step({
                rule: 'coordinate-inverse',
                data: { point, pair },
                title: msg('solve.systems.inverseCoordinates', {
                    point: (l) =>
                        Object.entries(point)
                            .map(([v, x]) => tex(rel('=', sym(v), x), l))
                            .join(notation(l).listWideTex),
                }),
                tex: eachLanguage((l) =>
                    aligned(
                        active.map((a) => {
                            const value = point[a.name];
                            const lines = [rel('=', a.expression, value)];
                            if (a.kind === 'log') lines.push(rel('=', a.arg, pow(baseNode(a.c), value)));
                            return [...lines, rel('=', sym(a.v), pair[a.v])]
                                .map((n) => tex(n, l))
                                .filter((s, i, arr) => s !== arr[i - 1])
                                .join('\\quad\\Rightarrow\\quad ');
                        }),
                    ),
                ),
            }),
        );
    }
    return steps;
}

export function eliminationSteps({
    coordinates,
    symmetric,
    inversions,
    tuple,
    equations: nodes,
    axes,
    back,
    lifted,
    pairs,
    rejected,
    guards = [],
    excluded = [],
    squared = [],
    coupled,
    powers,
}) {
    const steps = [];
    if (tuple) return steps;
    if (coordinates) return coordinateSteps(coordinates);
    if (inversions) {
        const { changes, guards } = inversions;
        steps.push(
            step({
                rule: 'invert-system-rows',
                title: msg('solve.systems.invertRows'),
                text: msg(guards.length ? 'solve.systems.equalLogs' : inversions.logFactors ? 'solve.systems.logFactors' : 'solve.systems.inverseRows'),
                data: { changes, guards },
                tex: eachLanguage((l) =>
                    aligned([
                        ...changes.map(
                            ({ index, original, equation }) =>
                                '(' + index + ')\\quad ' + tex(original, l) + '\\quad\\Longleftrightarrow\\quad ' + tex(equation, l),
                        ),
                        ...guards.map((g) => tex(g, l)),
                    ]),
                ),
            }),
        );
    }
    radicalSteps(steps, squared, coupled);
    const denominators = guards.filter((g) => g.op === '!=');
    if (denominators.length) {
        steps.push(
            step({
                title: msg('solve.systems.recordDomain'),
                text: msg('solve.systems.keepDomain'),
                tex: eachLanguage((l) => denominators.map((g) => tex(g, l)).join(notation(l).listWideTex)),
            }),
        );
        steps.push(
            step({
                title: msg('solve.systems.clearDenominators'),
                tex: eachLanguage((l) => aligned(nodes.map((n, i) => '(' + (i + 1) + ')\\quad ' + tex(n, l)))),
            }),
        );
    }
    if (symmetric) steps.push(...symmetricSteps(symmetric));
    if (powers) steps.push(...powerSteps(powers));
    for (const axis of axes) {
        if (axis.linear || axis.quadratic) steps.push(eliminate(axis, nodes));
        if (axis.isolation) {
            const { index, expression } = axis.isolation;
            steps.push(
                step({
                    title: msg('solve.systems.eliminate', { y: axis.y }),
                    text: msg('solve.systems.replace', { first: index + 1, second: 2 - index }),
                    tex: rel('=', sym(axis.y), expression),
                }),
            );
        }
        if (axis.at) {
            const { index, value, equation } = axis.at;
            steps.push(step({ title: msg('solve.systems.substitute_into_equation_2', { v: axis.y, value: texB(value), n: index + 1 }), tex: equation }));
        }
        steps.push(solveAxis(axis));
    }
    if (lifted) {
        const { x, y } = axes[0];
        for (const branch of lifted.cases) {
            const title = msg('solve.systems.substitute_into_equation_2', { v: x, value: texB(branch.value), n: branch.index + 1 });
            steps.push(solveBranch(y, branch, title));
        }
    }
    if (back) {
        const { x, y } = axes[0];
        steps.push(
            step({
                title: msg('solve.systems.find_for_each_root', { vj: y }),
                text: msg('solve.systems.back', { index: back.index + 1, formula: texB(rel('=', sym(y), back.expression)) }),
                tex: eachLanguage((l) =>
                    aligned(
                        [...back.candidates]
                            .sort((a, b) => approxOf(a[x]) - approxOf(b[x]))
                            .map((p) => tex(rel('=', sym(x), p[x]), l) + '\\quad\\Rightarrow\\quad ' + tex(rel('=', sym(y), p[y]), l)),
                    ),
                ),
            }),
        );
    }
    if (axes.length === 2 || rejected.length || excluded.length) {
        const sub = rejected.map(({ pair, index }) =>
            step({
                title: msg('solve.systems.reject', { index: index + 1 }),
                tex: eachLanguage((l) => {
                    const point = Object.values(pair)
                        .map((v) => tex(v, l))
                        .join(notation(l).listTex);
                    const n = substitute(nodes[index], pair);
                    return '(' + point + ')\\quad\\Rightarrow\\quad ' + tex(n.lhs, l) + '\\ne ' + tex(n.rhs, l);
                }),
            }),
        );
        for (const { pair, guard } of excluded) {
            steps.push(
                step({
                    title: msg('solve.systems.excludePoint', { guard: texB(guard) }),
                    tex: eachLanguage((l) => {
                        const point = Object.values(pair)
                            .map((v) => tex(v, l))
                            .join(notation(l).listTex);
                        const n = substitute(guard, pair);
                        return (
                            '(' +
                            point +
                            ')\\quad\\Rightarrow\\quad ' +
                            tex(rel({ '!=': '=', '>=': '<', '<=': '>', '>': '<=', '<': '>=' }[n.op], n.lhs, n.rhs), l)
                        );
                    }),
                }),
            );
        }
        steps.push(
            step({
                title: msg('solve.systems.match'),
                text: msg('solve.systems.filter', { total: rejected.length + excluded.length + pairs.length, kept: pairs.length }),
                sub,
            }),
        );
    }
    return steps;
}
