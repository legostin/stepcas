// solve/symmetric3 — Express symmetric polynomials in the three elementary symmetric functions.
// Exponents fit in one decimal digit each (total degree at most eight).
import { add, mul, num, pow, rel, sym } from '../core/ast.js';
import { Q } from '../core/rational.js';
import { simpOr } from './common.js';

const elementary = [[100, 10, 1], [110, 101, 11], [111]];

// For a >= b >= c the leading monomial of S^(a-b) P^(b-c) Q^c is
// x^a y^b z^c with coefficient one. Integer addition of the codes has
// no carry. Cache only the bounded set of basis elements, never user input.
const bases = new Map();
function basis(code) {
    if (bases.has(code)) return bases.get(code);
    const [a, b, c] = String(code).padStart(3, '0').split('').map(Number);
    if (a < b || b < c || a + b + c > 8) return null;
    const powers = [a - b, b - c, c];
    let terms = new Map([[0, 1]]);
    for (const [i, power] of powers.entries()) {
        for (let k = 0; k < power; k++) {
            const next = new Map();
            for (const [m, coeff] of terms) for (const t of elementary[i]) next.set(m + t, (next.get(m + t) ?? 0) + coeff);
            terms = next;
        }
    }
    const result = { powers, terms };
    bases.set(code, result);
    return result;
}

function symmetric(row) {
    for (const [key, c] of row) {
        const [a, b, d] = key;
        if (!row.get(b + a + d)?.eq(c) || !row.get(a + d + b)?.eq(c)) return false;
    }
    return true;
}

function reduce(row, names, squared) {
    const rest = new Map();
    for (const [key, c] of row) rest.set(Number(key) / (squared ? 2 : 1), c);
    const rhs = (rest.get(0) ?? Q.ZERO).neg();
    rest.delete(0);
    const parts = [];
    while (rest.size) {
        const code = Math.max(...rest.keys());
        const product = basis(code);
        if (!product) return null;
        const value = rest.get(code);
        parts.push(mul(num(value), ...product.powers.map((k, i) => (k ? pow(sym(names[i]), k) : num(1)))));
        for (const [term, coefficient] of product.terms) {
            const c = (rest.get(term) ?? Q.ZERO).sub(value.mul(coefficient));
            if (c.isZero()) rest.delete(term);
            else rest.set(term, c);
        }
    }
    return rel('=', simpOr(add(parts)), num(rhs));
}

export function symmetricRows(rows, vars, labels) {
    if (!rows.every(symmetric)) return null;
    const squared = rows.every((row) => [...row.keys()].every((k) => !/[^02468]/.test(k)));
    const [x, y, z] = vars.map((v) => (squared ? pow(sym(v), 2) : sym(v)));
    const names = Object.values(labels);
    const expressions = [add(x, y, z), add(mul(x, y), mul(x, z), mul(y, z)), mul(x, y, z)];
    const definitions = expressions.map((e, i) => rel('=', sym(names[i]), e));
    const equations = rows.map((row) => reduce(row, names, squared));
    if (equations.some((n) => !n)) return null;
    // Sum-of-powers rows have a short derivation via the cubic recurrence.
    const degrees = rows.flatMap((row) => {
        const keys = [...row.keys()].filter((k) => k !== '000');
        return keys.length === 3 && keys.every((k) => k.replaceAll('0', '').length === 1) ? [Number(keys[0].replaceAll('0', '')) / (squared ? 2 : 1)] : [];
    });
    return { squared, names, definitions, equations, degree: Math.max(0, ...degrees) };
}
