// solve/coach — recognise explicit answers and suggest a next move without exposing the solver's result.

import { freeVars, isConst, nodeSome, numValue } from '../core/ast.js';
import { linearForm } from '../core/poly.js';
import { msg } from '../i18n/index.js';
import { texB } from './common.js';
import { hasVariableDenominator } from './systemdomain.js';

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
    if (row.branches) return row.branches.every(explicit);
    const n = row.node;
    if (!n) return !!row.set;
    if (n.type === 'chain') return n.items.length === 3 && constant(n.items[0]) && variable(n.items[1]) && constant(n.items[2]);
    return !!isolated(n);
}

export function completed(row, vars) {
    if (row.condition) return false;
    if (row.system) {
        if (row.system.empty) return !row.branches;
        if (row.system.free) return null;
        if (row.join === 'or') return row.branches.every((b) => completed(b, vars));
        if (row.system.rows && row.system.rows.length < vars.length) return null;
        const assigned = new Set(
            row.branches.filter(({ node }) => node.op !== '!=').flatMap(({ node }) => (node.type === 'list' ? node.items.map(isolated) : [isolated(node)])),
        );
        return !assigned.has(null) && vars.every((v) => assigned.has(v));
    }
    if (!row.set) return null;
    if (row.join === 'and' && row.set.isEmpty()) return false;
    return explicit(row);
}

function suggest(n) {
    if (!n) return msg('solve.student.hint.answer');
    if (n.type === 'chain') return msg('solve.student.hint.chain');
    if (n.type !== 'rel') return msg('solve.student.hint.answer');
    const eq = n.op === '=';
    if (eq && ((product(n.lhs) && numValue(n.rhs)?.isZero()) || (product(n.rhs) && numValue(n.lhs)?.isZero()))) return msg('solve.student.hint.product');
    if (nodeSome(n, (x) => x.type === 'div' && !constant(x.den))) return msg('solve.student.hint.denominator');
    if (nodeSome(n, (x) => x.type === 'fn' && x.name === 'abs')) return msg('solve.student.hint.absolute');
    if (nodeSome(n, (x) => x.type === 'fn' && x.name === 'sqrt')) return msg('solve.student.hint.sqrt');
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
            if (variable(side) && !freeVars(other).includes(side.name) && freeVars(branches[1 - i].node).includes(side.name)) {
                return msg('solve.student.hint.replace', { part: 2 - i, v: texB(side), value: texB(other) });
            }
        }
    }
    return branches.some((b) => linearForm(b.node, freeVars(b.node))) ? msg('solve.student.hint.isolate') : msg('solve.student.hint.quadratics');
}

export function nextHint(row, pending) {
    if (pending) return msg('solve.student.hint.verify');
    if (row.condition || row.branches?.some((b) => b.condition)) return msg('solve.student.hint.indent');
    if (row.system) {
        if (row.system.empty) return msg('solve.student.hint.contradiction');
        if (row.join === 'or') return msg('solve.student.hint.pairs');
        if (row.branches.some((b) => hasVariableDenominator(b.node))) return msg('solve.student.hint.denominator');
        const i = row.branches.findIndex((b) => b.node.op !== '!=' && b.node.type !== 'list' && !isolated(b.node) && freeVars(b.node).length === 1);
        if (i >= 0) return msg('solve.student.hint.part', { part: i + 1, move: suggest(row.branches[i].node) });
        if (row.system.nonlinear && row.branches.length === 2) return nonlinearHint(row.branches);
        return row.branches.some((b) => isolated(b.node)) ? msg('solve.student.hint.substitute') : msg('solve.student.hint.eliminate');
    }
    if (!row.set) return null;
    const i = row.branches?.findIndex((b) => !explicit(b)) ?? -1;
    if (i >= 0) return msg('solve.student.hint.part', { part: i + 1, move: suggest(row.branches[i].node) });
    return suggest(row.node);
}
