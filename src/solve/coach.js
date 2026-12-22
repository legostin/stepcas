// solve/coach — recognise explicit answers and suggest a next move without exposing the solver's result.

import { add, freeVars, isConst, mapNode, neg, nodeEquals, nodeSome, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { linearForm, Poly } from '../core/poly.js';
import { msg } from '../i18n/index.js';
import { exactZero, tex, texB } from './common.js';
import { coupledRadicals } from './radicalsystem.js';
import { symbolicTurn } from './turns.js';
import { angle } from './periods.js';
import { trigAtom } from './trigexact.js';
import { harmonicForm } from './trigphase.js';
import { orderInput, varyingPower, varyingLog } from './logorder.js';
import { variableSquareRoot } from './radicalorder.js';
import { reciprocalHint } from './reciprocal.js';
import { radicalSign } from './surd.js';
import { hasVariableDenominator, isGuard, squareCondition } from './systemdomain.js';

const variable = (n) => n.type === 'sym' && !isConst(n);
const constant = (n) => !freeVars(n).length;
const product = (n) => n.type === 'mul' && n.args.filter((a) => !constant(a)).length > 1;

function isolated(n) {
    if (n?.type !== 'rel') return null;
    if (variable(n.lhs) && constant(n.rhs)) return n.lhs.name;
    if (variable(n.rhs) && constant(n.lhs)) return n.rhs.name;
    return null;
}

// Look at the student's notation. The engine knows the set even for a completely unsolved equation.
function explicit(row) {
    if (row.depressed) return row.depressed.finished ?? false;
    if (row.quadratic) return row.quadratic.finished;
    if (row.definition || row.using || row.domainClaim || row.caseAssumption || row.limited) return false;
    if (row.branches) return row.branches.every(explicit);
    if (row.arcs) return !!row.explicitArcs;
    if (row.restrictedArcs) return false;
    if (row.periodic) return !!row.explicitSeries;
    const n = row.node;
    if (!n) return !!row.set;
    if (n.type === 'chain') return n.items.length === 3 && constant(n.items[0]) && variable(n.items[1]) && constant(n.items[2]);
    return !!isolated(n);
}

export function completed(row, vars) {
    if (row.depressed) return row.depressed.finished ?? false;
    if (row.quadratic) return row.quadratic.finished;
    if (
        row.productClaim ||
        row.powerClaim ||
        row.carried ||
        row.cubic ||
        row.auxiliary ||
        row.condition ||
        row.definition ||
        row.using ||
        row.branches?.some((b) => b.using)
    )
        return false;
    if (row.system) {
        if (row.system.parametric) return true;
        if (row.system.empty) return !row.branches;
        if (row.system.free) return null;
        if (row.join === 'or') return row.branches.every((b) => completed(b, vars));
        if (row.system.rows && row.system.rows.length < vars.length) return null;
        const assigned = new Set(
            row.branches.filter(({ node }) => !isGuard(node)).flatMap(({ node }) => (node.type === 'list' ? node.items.map(isolated) : [isolated(node)])),
        );
        for (const n of row.implied ?? []) assigned.add(isolated(n));
        return !assigned.has(null) && vars.every((v) => assigned.has(v));
    }
    if (row.periodic || row.arcs) return explicit(row);
    if (!row.set) return null;
    if (row.join === 'and' && row.set.isEmpty()) return false;
    return explicit(row);
}

// Suggest a substitution only when it really leaves a quadratic in one new letter.
function quadraticSubstitution(n) {
    const variables = freeVars(n);
    if (variables.length !== 1) return null;
    const v = variables[0],
        t = sym(v === 't' ? 'u' : 't');
    const choices = [];
    nodeSome(n, (x) => {
        if (x.type === 'pow' && numValue(x.exp)?.eq(4)) choices.push(pow(x.base, 2));
        if (x.type === 'pow' && numValue(x.base)?.isPos() && variable(x.exp)) choices.push(x);
        if (x.type === 'fn' && ['sqrt', 'log', 'lg', 'ln', 'sin', 'cos', 'tan', 'cot'].includes(x.name) && variable(x.args.at(-1))) choices.push(x);
        return choices.length >= 6;
    });
    for (const value of choices) {
        let reduced = mapNode(n, (x) => {
            if (nodeEquals(x, value)) return t;
            if (x.type !== 'pow' || value.type !== 'pow') return;
            if (numValue(x.exp)?.eq(4) && nodeEquals(x.base, value.base)) return pow(t, 2);
            if (variable(value.exp) && nodeEquals(x.exp, value.exp) && numValue(x.base)?.eq(numValue(value.base).pow(2))) return pow(t, 2);
        });
        if (value.name === 'sqrt') reduced = substitute(reduced, { [v]: pow(t, 2) });
        const p = Poly.fromNode(rel('=', reduced.lhs, reduced.rhs), t.name);
        if (p?.degree === 2) return msg('solve.student.hint.quadraticSubstitution', { definition: texB(rel('=', t, value)), name: t.name });
    }
    return null;
}

function suggest(n) {
    if (!n) return msg('solve.student.hint.answer');
    if (n.type === 'chain') return msg('solve.student.hint.chain');
    if (n.type !== 'rel') return msg('solve.student.hint.answer');
    const eq = n.op === '=';
    const v = freeVars(n)[0];
    if (varyingPower(n, v)) return msg('solve.student.powerOrderHint');
    if (varyingLog(n, v)) return msg('solve.student.logOrderHint');
    if (orderInput(n, v)) return msg('solve.student.logDenHint');
    if (!eq && variableSquareRoot(n, freeVars(n)[0])) return msg('solve.student.rootOrderHint');
    if (eq && ((product(n.lhs) && numValue(n.rhs)?.isZero()) || (product(n.rhs) && numValue(n.lhs)?.isZero()))) return msg('solve.student.hint.product');
    if (nodeSome(n, (x) => x.type === 'div' && !constant(x.den))) return msg('solve.student.hint.denominator');
    if (nodeSome(n, (x) => x.type === 'fn' && x.name === 'abs')) return msg('solve.student.hint.absolute');
    if (eq) {
        for (const [left, right] of [
            [n.lhs, n.rhs],
            [n.rhs, n.lhs],
        ]) {
            if (left.type === 'pow' && numValue(left.exp)?.eq(2) && variable(left.base) && radicalSign(right) === 1) return msg('solve.student.hint.bothSigns');
        }
    }
    if (nodeSome(n, (x) => x.type === 'pow' && numValue(x.exp)?.eq(4))) {
        const hint = reciprocalHint(n, v);
        if (hint) return hint;
    }
    if (v && nodeSome(n, (t) => t.type === 'pow' && numValue(t.exp)?.eq(3))) {
        const p = Poly.fromNode(rel('=', n.lhs, n.rhs), v);
        if (p?.degree === 3 && !p.rationalRoots().length) return msg('solve.cubic.start');
    }
    const change = quadraticSubstitution(n);
    if (change) return change;
    if (nodeSome(n, (x) => x.type === 'fn' && x.name === 'sqrt' && !constant(x))) return msg('solve.student.hint.sqrt');
    if (nodeSome(n, (x) => x.type === 'fn' && ['log', 'lg', 'ln'].includes(x.name))) return msg('solve.student.hint.log');
    if (nodeSome(n, (x) => x.type === 'pow' && !constant(x.exp))) return msg('solve.student.hint.power');
    if (constant(n)) return msg('solve.student.hint.answer');
    if (linearForm(n, freeVars(n))) {
        if (!constant(n.lhs) && !constant(n.rhs)) return msg('solve.student.hint.collect');
        const side = constant(n.lhs) ? n.rhs : n.lhs;
        if (side.type === 'add') return msg('solve.student.hint.move');
        if (!isolated(n)) return eq ? msg('solve.student.hint.divide') : msg('solve.student.hint.reverse');
    }
    if (!eq) return msg('solve.student.hint.intervals');
    if (nodeSome(n, (x) => x.type === 'pow' && numValue(x.exp)?.eq(2))) return msg('solve.student.hint.square');
    return msg('solve.student.hint.answer');
}

// Give a move specific to the two equations, without revealing a coordinate.
function quadraticHint(nodes) {
    const [first, second] = nodes;
    const variables = freeVars(first);
    const residual = (n) => add(n.lhs, neg(n.rhs));
    if (variables.length !== 2 || freeVars(second).length !== 2) return null;
    for (const [i, n] of nodes.entries()) {
        if (!product(n.lhs) || !numValue(n.rhs)) continue;
        if (numValue(n.rhs).isZero()) return msg('solve.student.hint.part', { part: i + 1, move: msg('solve.student.hint.product') });
        const other = nodes[1 - i];
        const squares = other.lhs;
        if (
            n.lhs.args.length === 2 &&
            n.lhs.args.every(variable) &&
            numValue(other.rhs) &&
            squares.type === 'add' &&
            squares.args.length === 2 &&
            squares.args.every((a) => a.type === 'pow' && variable(a.base) && numValue(a.exp)?.eq(2))
        ) {
            const formula = texB(pow(add(n.lhs.args), 2));
            return msg('solve.student.hint.completeSquare', { first: 2 - i, second: i + 1, formula });
        }
    }
    const difference = linearForm(add(residual(first), neg(residual(second))), variables);
    if (difference && variables.some((v) => !difference.coeffs[v].isZero())) return msg('solve.student.hint.subtract');
    const sum = add(residual(first), residual(second));
    for (const v of variables) {
        const p = Poly.fromNode(sum, v);
        if (p && p.degree === 2) return msg('solve.student.hint.addSquares', { v });
    }
    return null;
}

function nonlinearHint(branches) {
    if (branches.some((b) => b.node.type === 'list')) return msg('solve.student.hint.pairs');
    for (const [i, { node }] of branches.entries()) {
        const { lhs, rhs } = node;
        for (const [side, other] of [
            [lhs, rhs],
            [rhs, lhs],
        ]) {
            if (side.type === 'pow' && numValue(side.exp)?.eq(2) && numValue(other)?.isPos()) {
                return msg('solve.student.hint.part', { part: i + 1, move: msg('solve.student.hint.bothSigns') });
            }
            if (
                variable(side) &&
                other.type === 'pow' &&
                variable(other.base) &&
                other.base.name !== side.name &&
                numValue(other.exp)?.eq(2) &&
                nodeSome(branches[1 - i].node, (x) => x.type === 'pow' && x.base.name === other.base.name && numValue(x.exp)?.eq(2))
            ) {
                return msg('solve.student.hint.replaceSquare', { part: 2 - i, square: texB(other), v: texB(side) });
            }
            if (variable(side) && !freeVars(other).includes(side.name) && freeVars(branches[1 - i].node).includes(side.name)) {
                return msg('solve.student.hint.replace', { part: 2 - i, v: texB(side), value: texB(other) });
            }
        }
    }
    if (branches.some((b) => linearForm(b.node, freeVars(b.node)))) return msg('solve.student.hint.isolate');
    return quadraticHint(branches.map((b) => b.node)) ?? msg('solve.student.hint.quadratics');
}

function trigHint(row) {
    const series = row.periodic ?? row.series;
    if (!series.length) return msg('solve.student.hint.noAngles');
    if (row.index) return msg(row.series && row.explicitSeries ? 'solve.student.hint.selectIntegers' : 'solve.student.hint.dividePeriod');
    if (row.join === 'or') return msg('solve.student.hint.seriesCases');
    const n = row.node;
    if (n?.type === 'rel') {
        if ((product(n.lhs) && numValue(n.rhs)?.isZero()) || (product(n.rhs) && numValue(n.lhs)?.isZero())) return msg('solve.student.hint.product');
        const [v] = freeVars(n);
        const atoms = [];
        nodeSome(n, (t) => {
            if (trigAtom(t) && !constant(t)) atoms.push(t);
            return false;
        });
        if (atoms.length === 2 && atoms[0].name === 'sin' && atoms[1].name === 'cos') {
            const [a, b] = atoms.map((t) => angle(t.args[0], v));
            if (a && b && a.k.eq(b.k.mul(2)) && a.s.eq(b.s.mul(2))) return msg('solve.student.hint.doubleAngle');
        }
        if (atoms.length === 3 && n.lhs.type === 'add' && atoms.every((t) => t.name === atoms[0].name && ['sin', 'cos'].includes(t.name))) {
            const args = atoms.map((t) => angle(t.args[0], v));
            if (args.every(Boolean)) {
                const [a, b, c] = args.sort((a, b) => a.k.cmp(b.k));
                if (!a.k.eq(b.k) && a.k.add(c.k).eq(b.k.mul(2)) && a.s.add(c.s).eq(b.s.mul(2))) return msg('solve.student.hint.pairAngles');
            }
        }
        const substitution = quadraticSubstitution(n);
        if (substitution) return substitution;
    }
    if (series.some((f) => symbolicTurn(f.base))) return msg('solve.trigIneq.equationHint');
    return msg('solve.student.hint.period');
}

export function nextHint(row, pending) {
    const triple = Object.keys(row.system?.pairs?.[0] ?? {}).length === 3;
    if (pending && triple) return msg('solve.triples.verify');
    if (pending) return msg(row.system ? 'solve.student.hint.verifyPairs' : 'solve.student.hint.verify');
    if (row.depressed) {
        const { all, assigned, constants, R, terms } = row.depressed;
        if (all) return msg('solve.cubic.interval');
        if (Object.keys(assigned).length) return msg('solve.cubic.next');
        if (Object.keys(row.depressed.shifted).length === (row.depressed.D.isPos() ? 3 : 1)) return msg('solve.cubic.applyShift');
        if (constants.theta) return msg('solve.cubic.anglesNext');
        if (Object.keys(terms).length) return msg(Object.keys(terms).length === 2 ? 'solve.cubic.addTerms' : 'solve.cubic.otherTerm');
        if (R.isZero()) return msg('solve.cubic.repeated');
        if (constants.D || constants.Delta || constants.R || constants.h || constants.k)
            return msg(R.isPos() ? 'solve.cubic.useCubes' : 'solve.cubic.useAngles');
        return msg('solve.cubic.parameterOk');
    }
    if (row.quadratic) {
        const q = row.quadratic;
        if (q.coefficient && q.all) return msg('solve.triples.testCandidates');
        if (q.sign < 0 && (q.part || q.power)) return msg('solve.student.hint.contradiction');
        if (q.all || q.sign < 0)
            return msg(q.op !== '=' ? 'solve.quadraticWork.interval' : q.part || q.power ? 'solve.quadraticWork.pairs' : 'solve.quadraticWork.end');
        if (Object.keys(q.assigned).length) return msg('solve.quadraticWork.next');
        if (q.constants.D || q.constants.Delta) return msg(q.sign ? 'solve.quadraticWork.positive' : 'solve.quadraticWork.double');
        return msg('solve.quadraticWork.start');
    }
    if (row.coefficientEquation) return msg('solve.triples.nextCoefficient');
    if (row.productClaim) return msg(row.system.empty ? 'solve.student.hint.contradiction' : 'solve.triples.hintproducts');
    if (row.powerClaim) return msg(row.system.empty ? 'solve.student.hint.contradiction' : 'solve.triples.complete');
    if (row.carried) return msg('solve.triples.finish');
    if (row.cubic?.name) {
        if (row.system.empty) return msg('solve.student.hint.contradiction');
        if (row.cubic.all && row.system.triple?.reduction?.squared) return msg('solve.triples.independentSigns');
        if (row.cubic.all) return msg('solve.triples.arrange');
        return msg(Object.keys(row.cubic.assigned).length ? 'solve.triples.nextIndex' : 'solve.triples.cubicOk');
    }
    if (row.auxiliary) return msg('solve.systems.vietaHint', { name: row.auxiliary.name });
    if (row.limited && isolated(row.node)) return msg('solve.student.intersectDomain');
    if (row.domainClaim && !row.system) return suggest(row.main);
    if (row.definition?.lhs.name === 'R') return msg('solve.trigIneq.phaseHint');
    if (row.definition?.lhs.type === 'fn') return msg('solve.trigIneq.coordinate');
    if (row.definition) return msg('solve.student.hint.rewrite', { name: texB(row.definition.lhs) });
    if ((row.arcs || row.restrictedArcs || row.series || row.periodic) && row.node?.type === 'rel' && !row.index) {
        if (nodeSome(row.node, (n) => n.type === 'fn' && n.name === 'abs' && !constant(n))) return msg('solve.trigIneq.absSign');
        const form = harmonicForm(row.node, freeVars(row.node)[0]);
        if (form?.sa && form.sb) return msg('solve.trigIneq.amplitudeHint');
    }
    const used = row.using ?? row.branches?.find((b) => b.using)?.using;
    if (used) {
        const n = row.written;
        if (!row.system && n?.type === 'rel' && !isolated(n)) return suggest(n);
        return msg('solve.student.hint.backSubstitute', { definition: texB(used[0]) });
    }
    if (row.condition || row.branches?.some((b) => b.condition)) return msg('solve.student.hint.indent');
    if (row.system) {
        if (row.system.empty) return msg('solve.student.hint.contradiction');
        if (row.join === 'or') return msg(triple ? 'solve.triples.complete' : 'solve.student.hint.pairs');
        if (row.system.rows && row.system.rows.length < row.system.variableCount) return msg('solve.student.hint.parameters');
        if (row.system.triple?.restrictions.length && !row.domainClaim) return msg('solve.student.hint.denominator');
        if (row.system.triple) {
            const { method, v, index, productSystem, reduction, variants } = row.system.triple;
            if (productSystem) return msg('solve.triples.hintCoupled');
            if (reduction?.squared) return msg('solve.triples.hintSquared');
            if (reduction?.degree > 3 && !row.cubic) return msg('solve.triples.hintPowerSum');
            if (variants?.length > 1) return msg('solve.triples.hintSeveral');
            return msg(`solve.triples.hint${method}`, { v, i: index + 1 });
        }
        if (row.system.symmetric)
            return msg('solve.systems.symmetricHint', { definitions: (l) => row.system.symmetric.map((n) => tex(n, l)).join(',\\quad ') });
        if (row.system.inversions) return msg('solve.systems.invertHint', { index: row.system.inversions.changes[0].index });
        if (row.system.coordinates)
            return msg('solve.systems.coordinatesHint', {
                definitions: (l) => row.system.coordinates.map((a) => tex(rel('=', sym(a.name), a.expression), l)).join(',\\quad '),
            });
        if (row.branches.some((b) => hasVariableDenominator(b.node))) return msg('solve.student.hint.denominator');
        const plans = row.branches.map(({ node }) => squareCondition(node, freeVars(node)));
        if (coupledRadicals(plans)) return msg('solve.student.hint.combineRadicals');
        for (const [index, change] of plans.entries()) {
            const first = change?.stages[0];
            if (!first) continue;
            const part = index + 1;
            if (first.variable) return msg('solve.student.hint.factorZero', { part });
            const same = (x, y) => nodeEquals(x, y) || exactZero(add(x, neg(y))) === true;
            if (!(same(first.isolated.lhs, change.original.lhs) && same(first.isolated.rhs, change.original.rhs)))
                return msg('solve.student.hint.isolateRadical', { part, equation: texB(first.isolated), condition: texB(first.guard) });
            return msg('solve.student.hint.squareSystem', { part, condition: texB(first.guard) });
        }
        if (row.system.powers) {
            const axes = row.system.powers.filter((a) => a.degree > 1);
            return msg(axes.some((a) => a.degree % 2) ? 'solve.systems.oddHint' : 'solve.systems.powerHint', {
                definitions: (l) => axes.map((a) => tex(rel('=', sym(a.name), a.expression), l)).join(',\\quad '),
            });
        }
        const i = row.branches.findIndex((b) => !isGuard(b.node) && b.node.type !== 'list' && !isolated(b.node) && freeVars(b.node).length === 1);
        if (i >= 0) return msg('solve.student.hint.part', { part: i + 1, move: suggest(row.branches[i].node) });
        if (row.system.nonlinear && row.branches.length === 2) return nonlinearHint(row.branches);
        return row.branches.some((b) => isolated(b.node)) ? msg('solve.student.hint.substitute') : msg('solve.student.hint.eliminate');
    }
    if (row.arcs || row.restrictedArcs || row.branches?.some((b) => b.restrictedArcs)) {
        if (row.restrictedArcs && row.index) return msg('solve.trigIneq.hintSelect');
        if (row.node?.type === 'rel') {
            if (hasVariableDenominator(row.node)) return msg('solve.trigIneq.fractionHint');
            const sub = quadraticSubstitution(row.node);
            if (sub) return sub;
        }
        if ((row.arcs ?? row.restrictedArcs)?.set.parts.some((p) => p.lo.turn || p.hi.turn)) return msg('solve.trigIneq.inverseHint');
        return msg('solve.trigIneq.hint');
    }
    if (row.series || row.periodic) return trigHint(row);
    if (row.branches?.some((b) => b.series))
        return msg(row.branches.every((b) => b.explicitSeries) ? 'solve.student.hint.selectIntegers' : 'solve.student.hint.seriesCases');
    if (!row.set) return null;
    const i = row.branches?.findIndex((b) => !explicit(b)) ?? -1;
    if (i >= 0) return msg('solve.student.hint.part', { part: i + 1, move: suggest(row.branches[i].node) });
    return suggest(row.node);
}
