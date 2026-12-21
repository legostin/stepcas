// solve/elimination — explain exact elimination and the matching of coordinates in polynomial systems.

import { Poly } from '../core/poly.js';
import { add, div, mul, neg, num, pow, rel, substitute, sym } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg, notation } from '../i18n/index.js';
import { approxOf, simpOr, tex, texB } from './common.js';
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
        const D = d.toNode(x);
        const C = c.neg().toNode(x);
        if (!d.degree) {
            const value = simpOr(div(C, D));
            return step({
                title,
                text: msg('solve.systems.replace', { first: index + 1, second: 2 - index }),
                tex: eachLanguage((l) => aligned([tex(rel('=', sym(y), value), l), tex(substitute(nodes[1 - index], { [y]: value }), l), tex(result, l)])),
            });
        }
        // d may vanish. The polynomial is necessary and may introduce extra roots.
        const factor = degree === 1 ? D : pow(D, num(degree));
        const dy = product(D, sym(y));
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

function solveAxis({ x, values, polynomial, local }) {
    if (local) return solveBranch(x, local, msg('solve.systems.solve_for', { vk: x }));
    // Only use the equation solver for a worked derivation. The certificate determines the roots.
    const roots = values.map((node) => ({ node, approx: approxOf(node) })).sort((a, b) => a.approx - b.approx);
    const worked = polynomial && solveEquation(rel('=', polynomial.toNode(x), num(0)), x);
    const exact =
        worked &&
        (worked.kind === 'none' ? !roots.length : worked.kind === 'roots' && worked.roots.length === roots.length && worked.roots.every((r) => !r.approxOnly));
    return step({
        title: msg('solve.systems.solve_for', { vk: x }),
        tex: eachLanguage((l) => rootsTex(roots, x, l)),
        sub: exact ? worked.steps.slice(0, -1) : [],
    });
}

export function eliminationSteps({ equations: nodes, axes, back, lifted, pairs, rejected, guards, excluded, squared }) {
    const steps = [];
    for (const { original, equation, guard, index, absolute } of squared) {
        steps.push(
            step({
                title: msg('solve.systems.squareWithSign', { n: index + 1 }),
                text: absolute ? msg('solve.systems.absoluteSign') : msg('solve.systems.rootSign'),
                tex: eachLanguage((l) => aligned([tex(original, l), tex(equation, l) + notation(l).listWideTex + tex(guard, l)])),
            }),
        );
    }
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
                        return '(' + point + ')\\quad\\Rightarrow\\quad ' + tex(rel({ '!=': '=', '>=': '<', '<=': '>' }[n.op], n.lhs, n.rhs), l);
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
