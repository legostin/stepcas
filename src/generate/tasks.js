// generate/tasks — tasks built backwards from their answers, for trainers and for the bench.
//
//   generateTask('quadratic-eq', {seed: 7, level: 2}) → {family, level, seed, op, task, prompt (a message), answer, …}
//   TASK_KINDS — the list of kinds; generateSet(kind, {count, seed, level}) — a reproducible batch.
//
// Every answer comes from the construction (roots → equation, solution → system, critical points → cubic),
// never from the solver, so a generated task can check the solver. The same seed gives the same task.
// Level 1: small integers; level 2: wider ranges and the usual traps (an extraneous root, a negative leading
// coefficient); level 3: fractions and longer forms.
import { Q } from '../core/rational.js';
import { msg } from '../i18n/index.js';

const gcdInt = (a, b) => (b ? gcdInt(b, a % b) : Math.abs(a));

/* ------------------------------------------------------------------ randomness */

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function rng(seed) {
    const r = mulberry32(seed);
    const int = (a, b) => a + Math.floor(r() * (b - a + 1));
    const nz = (a, b) => {
        for (;;) {
            const x = int(a, b);
            if (x !== 0) return x;
        }
    };
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const distinct = (n, a, b, avoid = []) => {
        const out = [];
        while (out.length < n) {
            const x = int(a, b);
            if (!out.includes(x) && !avoid.includes(x)) out.push(x);
        }
        return out;
    };
    return { r, int, nz, pick, distinct };
}

/* ------------------------------------------------------------------ writing expressions */

const q = (x) => Q.of(x);
const qs = (x) => q(x).toString(); // "3", "-3/4"
// a number as a factor or a term: fractions in brackets
// a polynomial from its coefficients, highest degree first: [1, -5, 6] → "x^2 - 5x + 6"
function poly(coeffs, v = 'x') {
    const n = coeffs.length - 1;
    let out = '';
    coeffs.forEach((c0, i) => {
        const c = q(c0);
        if (c.isZero()) return;
        const d = n - i;
        const neg = c.isNeg();
        const a = c.abs();
        const mono = d === 0 ? '' : d === 1 ? v : `${v}^${d}`;
        const coef = d > 0 && a.isOne() ? '' : a.isInt() || d === 0 ? a.toString() : `(${a.toString()})`;
        const term = `${coef}${mono}`;
        out += out ? (neg ? ` - ${term}` : ` + ${term}`) : neg ? `-${term}` : term;
    });
    return out || '0';
}
// (x − r) with r a rational: "x - 3", "x + 3", "2x - 1" for r = 1/2
function lin(r0, v = 'x') {
    const r = q(r0);
    if (r.isZero()) return v;
    const p = r.n;
    const d = r.d;
    const lead = d === 1n ? v : `${d}${v}`;
    return p < 0n ? `${lead} + ${-p}` : `${lead} - ${p}`;
}
// the product of (x − rᵢ) with integer-coefficient linear factors, expanded: coefficients high → low
function fromRoots(roots, k = 1) {
    let c = [q(k)];
    for (const r0 of roots) {
        const r = q(r0);
        const [a, b] = [new Q(r.d), new Q(-r.n)]; // d·x − n
        const next = new Array(c.length + 1).fill(Q.ZERO);
        c.forEach((ci, i) => {
            next[i] = next[i].add(ci.mul(a));
            next[i + 1] = next[i + 1].add(ci.mul(b));
        });
        c = next;
    }
    return c;
}
const setText = (parts) => parts.join(' U ');
const iv = (a, b, lc, hc) => `${lc ? '[' : '('}${a === null ? '-inf' : qs(a)}; ${b === null ? '+inf' : qs(b)}${hc ? ']' : ')'}`;
const SOLVE = msg('generate.tasks.solve_equation');
// k·x as an exponent or an argument: x, -x, 3x
const kx = (k, v = 'x') => (k === 1 ? v : k === -1 ? `-${v}` : `${k}${v}`);
// c·e^(kx) as a term: e^(x), -e^(-x), 3e^(2x); a constant when k = 0
const expTerm = (c, k) => (k === 0 ? String(c) : `${c === 1 ? '' : c === -1 ? '-' : c}e^(${kx(k)})`);
// a sum of terms c·rest with tidy signs: [[3, 'x^2'], [-2, 'x'], [5, '']] → "3x^2 - 2x + 5"
function sum(terms) {
    let out = '';
    for (const [c0, rest] of terms) {
        const c = q(c0);
        if (c.isZero()) continue;
        const a = c.abs();
        const coef = rest && a.isOne() ? '' : a.isInt() ? a.toString() : `(${a.toString()})`;
        const term = `${coef}${rest}`;
        out += out ? (c.isNeg() ? ` - ${term}` : ` + ${term}`) : c.isNeg() ? `-${term}` : term;
    }
    return out || '0';
}

/* ------------------------------------------------------------------ generators */

function pairTask(task, solutions) {
    return { op: 'system', task, prompt: msg('generate.tasks.solve_system'), answer: { solutions: solutions.map((pair) => pair.map(String)) } };
}

// The right triangle determines the principal angle. Non-table heights
// have odd prime denominators. Build the reflected values independently.
function inverseTask(g, level, inequality) {
    const d = g.pick([3, 5, 7, 11, 13]);
    const n = g.int(1, d - 1);
    const f = g.pick(level === 2 ? ['tan', 'cot'] : ['sin', 'cos']);
    const a = level === 3 ? 1 : g.int(1, 4);
    const divide = (s) => (a === 1 ? s : s + '/' + a);
    const alpha = divide('a' + f + '(' + n + '/' + d + ')');
    const half = divide('pi');
    const period = level === 1 ? divide('2pi') : half;
    const atom = f + '(' + kx(a) + ')';
    const interval = ['0', 'pi'];
    const lhs = level === 3 ? d * d + atom + '^2' : d + atom;
    const rhs = level === 3 ? n * n : n;
    if (!inequality) {
        const task = lhs + ' = ' + rhs;
        if (level === 3)
            return {
                op: 'solve',
                task,
                interval,
                answer: { roots: [alpha, 'pi-' + alpha] },
                prompt: msg('generate.tasks.solve_and_find_roots_on', { lo: '0', hi: 'pi' }),
            };
        const families = [[alpha, period]];
        if (level === 1) families.push([f === 'sin' ? half + '-' + alpha : '-' + alpha, period]);
        return { op: 'solve', task, answer: { families }, prompt: SOLVE };
    }
    const above = g.pick([true, false]),
        closed = g.pick([true, false]);
    const task = lhs + (above ? ' >' : ' <') + (closed ? '= ' : ' ') + rhs;
    const left = closed ? '[' : '(',
        right = closed ? ']' : ')';
    const band = (lo, hi, lc = left, hc = right) => lc + lo + '; ' + hi + hc;
    // Between α and π−α sine is larger, while |cos| is smaller.
    if (level === 3) {
        const end = 'pi-' + alpha;
        const set = above === (f === 'sin') ? band(alpha, end) : setText([band('0', alpha, '['), band(end, 'pi', left, ']')]);
        return { op: 'ineq', task, interval, answer: { set }, prompt: msg('generate.tasks.solve_on_interval', { lo: '0', hi: 'pi' }) };
    }
    let base;
    if (level === 1) {
        const end = (f === 'sin' ? half : period) + '-' + alpha;
        base = above === (f === 'sin') ? band(alpha, end) : setText([band('0', alpha, '['), band(end, period, left, ')')]);
    } else if (f === 'tan') {
        const pole = 'pi/' + 2 * a;
        base = above ? band(alpha, pole, left, ')') : setText([band('0', alpha, '['), band(pole, period, '(', ')')]);
    } else {
        base = above ? band('0', alpha, '(') : band(alpha, period, left, ')');
    }
    return { op: 'ineq', task, answer: { base, period }, prompt: msg('generate.tasks.solve_inequality') };
}

// Construct crossings geometrically. At level 2 the line passes through
// the point at angle zero. At level 3 it cuts a Pythagorean triangle above
// the value at both endpoints, so both roots lie inside the chosen turn.
function phaseTask(g, level, inequality) {
    let a = g.int(2, 12),
        b = g.int(1, a - 1),
        c = 0;
    const k = level === 2 ? g.int(2, 5) : 1;
    const positive = g.pick([true, false]),
        closed = g.pick([true, false]);
    const negative = g.pick([true, false]),
        reflected = level === 3 && g.pick([true, false]);
    const atom = kx(k);
    const bounded = level === 3;
    let r;
    if (bounded) {
        [a, b, r] = g.pick([
            [4, 3, 5],
            [12, 5, 13],
            [15, 8, 17],
            [24, 7, 25],
            [21, 20, 29],
            [35, 12, 37],
            [40, 9, 41],
        ]);
        c = g.int(b + 1, r - 1);
    } else if (level === 2) c = negative ? -b : b;
    const lhs = (reflected ? '-' : '') + a + 'sin(' + atom + ')' + (negative ? ' - ' : ' + ') + (b === 1 ? '' : b) + 'cos(' + atom + ')';
    const task = lhs + ' ' + (inequality ? (positive ? '>' : '<') + (closed ? '=' : '') : '=') + ' ' + c;
    const phi = 'atan(' + b + '/' + a + ')';
    const period = k === 1 ? '2pi' : '2pi/' + k;
    const interval = ['0', '2pi'];
    let lo, hi;
    if (level === 1) {
        lo = negative ? phi : 'pi-' + phi;
        hi = negative ? 'pi+' + phi : '2pi-' + phi;
    } else if (level === 2) {
        lo = '0';
        hi = '(pi' + (negative ? '+' : '-') + '2*' + phi + ')/' + k;
    } else {
        const alpha = 'asin(' + c + '/' + r + ')';
        const shift = (negative !== reflected ? '+' : '-') + phi;
        lo = (reflected ? 'pi+' : '') + alpha + shift;
        hi = (reflected ? '2pi-' : 'pi-') + alpha + shift;
    }
    if (!inequality) {
        if (bounded)
            return { op: 'solve', task, interval, prompt: msg('generate.tasks.solve_and_find_roots_on', { lo: '0', hi: '2pi' }), answer: { roots: [lo, hi] } };
        return {
            op: 'solve',
            task,
            prompt: SOLVE,
            answer: {
                families:
                    level === 1
                        ? [[lo, 'pi']]
                        : [
                              [lo, period],
                              [hi, period],
                          ],
            },
        };
    }
    const band = (l, h, lc, hc) => (lc ? '[' : '(') + l + '; ' + h + (hc ? ']' : ')');
    const inside = positive === (level !== 1 || negative);
    const parts = inside ? [band(lo, hi, closed, closed)] : [band(hi, period, closed, bounded)];
    if (!inside && lo !== '0') parts.unshift(band('0', lo, true, closed));
    if (!inside && lo === '0' && closed) parts.unshift('{0}');
    if (bounded)
        return { op: 'ineq', task, interval, prompt: msg('generate.tasks.solve_on_interval', { lo: '0', hi: '2pi' }), answer: { set: setText(parts) } };
    return { op: 'ineq', task, prompt: msg('generate.tasks.solve_inequality'), answer: { base: setText(parts), period } };
}

// One crossing in each quadrant, with opposite points identified by |f|.
// Solve the last level on a closed turn so the endpoints can both belong.
function absoluteTrigTask(g, level, inequality) {
    const bounded = level === 3;
    const d = g.pick([3, 5, 7, 11, 13, 17]),
        n = g.int(1, d - 1);
    const k = bounded ? 1 : g.int(1, 4);
    const f = g.pick(level === 2 ? ['tan', 'cot'] : ['sin', 'cos']);
    const atom = '|' + f + '(' + kx(k) + ')|';
    const lhs = bounded ? '|' + d + 'sin(x)|' : atom;
    const rhs = bounded ? '|' + (n === 1 ? '' : n) + 'cos(x)|' : n + '/' + d;
    const divide = (s) => (k === 1 ? s : s + '/' + k);
    const period = divide('pi');
    const alpha = divide((bounded ? 'atan' : 'a' + f) + '(' + n + '/' + d + ')');
    const beta = period + '-' + alpha;
    const interval = ['0', '2pi'];
    if (!inequality) {
        const task = lhs + ' = ' + rhs;
        if (bounded)
            return {
                op: 'solve',
                task,
                interval,
                answer: { roots: [alpha, beta, 'pi+' + alpha, '2pi-' + alpha] },
                prompt: msg('generate.tasks.solve_and_find_roots_on', { lo: '0', hi: '2pi' }),
            };
        return {
            op: 'solve',
            task,
            prompt: SOLVE,
            answer: {
                families: [
                    [alpha, period],
                    [beta, period],
                ],
            },
        };
    }
    const above = g.pick([true, false]),
        closed = g.pick([true, false]);
    const task = lhs + (above ? ' >' : ' <') + (closed ? '= ' : ' ') + rhs;
    const left = closed ? '[' : '(',
        right = closed ? ']' : ')';
    const band = (lo, hi, l = left, r = right) => l + lo + '; ' + hi + r;
    if (bounded) {
        const gamma = 'pi+' + alpha,
            delta = '2pi-' + alpha;
        const parts = above ? [band(alpha, beta), band(gamma, delta)] : [band('0', alpha, '['), band(beta, gamma), band(delta, '2pi', left, ']')];
        return { op: 'ineq', task, interval, answer: { set: setText(parts) }, prompt: msg('generate.tasks.solve_on_interval', { lo: '0', hi: '2pi' }) };
    }
    const middle = above === (f === 'sin' || f === 'tan');
    const pole = 'pi/' + 2 * k;
    const base = !middle
        ? setText([band('0', alpha, f === 'cot' ? '(' : '['), band(beta, period, left, ')')])
        : f === 'tan'
          ? setText([band(alpha, pole, left, ')'), band(pole, beta, '(')])
          : band(alpha, beta);
    return { op: 'ineq', task, prompt: msg('generate.tasks.solve_inequality'), answer: { period, base } };
}

// Build from the two actual roots. For odd powers, the sum and
// product determine their powers uniquely up to order. With a
// difference the other pair is (-b,-a).
function vietaSystem(g, level, kind) {
    const [i, j, k] = g.distinct(3, 1, 9);
    const a = i * g.pick([-1, 1]),
        b = j * g.pick([-1, 1]);
    const p = a * b,
        s = a + b;
    const both = [
            [a, b],
            [b, a],
        ],
        reflected = [
            [a, b],
            [-b, -a],
        ];
    const sum = 'x^3 + y^3 = ' + (a ** 3 + b ** 3);
    const difference = 'x^3 - y^3 = ' + (a ** 3 - b ** 3);
    const product = 'xy = ' + p;
    const mixed = 'x^2 y + x y^2 = ' + p * s;
    if (kind === 'independent') {
        const [m, n] = [
            [3, 3],
            [5, 4],
            [7, 5],
        ][level - 1];
        const A = a ** m,
            B = b ** n;
        const u = 'x^' + m,
            v = 'y^' + n;
        const system =
            level === 3
                ? u + ' + 2' + v + ' = ' + (A + 2 * B) + '; 3' + u + ' - ' + v + ' = ' + (3 * A - B)
                : u + ' + ' + v + ' = ' + (A + B) + '; ' + u + ' - ' + v + ' = ' + (A - B);
        return pairTask(
            system,
            level === 2
                ? [
                      [a, b],
                      [a, -b],
                  ]
                : [[a, b]],
        );
    }
    if (kind === 'cube') {
        if (level === 2) return pairTask(difference + '; ' + product, reflected);
        return pairTask(sum + '; ' + (level === 1 ? product : mixed), both);
    }
    if (kind === 'odd') {
        if (level === 1) return pairTask(sum + '; x^3 y^3 = ' + p ** 3, both);
        if (level === 2) return pairTask('x^5 + y^5 = ' + (a ** 5 + b ** 5) + '; ' + product, both);
        return pairTask('x^7 - y^7 = ' + (a ** 7 - b ** 7) + '; ' + product, reflected);
    }
    if (kind === 'sign') {
        if (level === 1) return pairTask('(x + y)^3 = ' + s ** 3 + '; ' + product, both);
        const squares = a * a + b * b;
        const first = level === 2 ? 'x^2 + y^2 = ' + squares : '(x + y)^4 = ' + s ** 4;
        return pairTask(first + '; x^3 y + x y^3 = ' + p * squares, [...both, [-a, -b], [-b, -a]]);
    }
    if (kind === 'domain') {
        const residual = level === 2 ? lin(p * s, 'x^2 y + x y^2') : lin(p, 'xy');
        const denominator = level === 1 ? lin(a) : level === 2 ? lin(b, 'y') : lin(s, 'x + y');
        const task = (level === 3 ? difference : sum) + '; (' + residual + ')/(' + denominator + ') = 0';
        return pairTask(task, [level === 3 ? [-b, -a] : [b, a]]);
    }
    // Either x=a or y=a. On each line the other coordinate solves a
    // polynomial with three or four distinct roots, none equal to a.
    const fixed = level === 2 ? j + k + i : i;
    const roots = level === 1 ? [-j, 0, j] : level === 2 ? [j, k, -j - k] : [-j, j, -k, k];
    const line = '(' + lin(fixed) + ')(' + lin(fixed, 'y') + ') = 0';
    const c = level === 1 ? j * j : level === 2 ? j * j + j * k + k * k : j * j + k * k;
    const first =
        level === 3
            ? 'x^4 + y^4 - ' + c + '(x^2 + y^2) = ' + (fixed ** 4 - c * fixed ** 2 - (j * k) ** 2)
            : 'x^3 + y^3 - ' + c + '(x + y) = ' + (fixed ** 3 - c * fixed + (level === 1 ? 0 : -j * k * (j + k)));
    return pairTask(
        first + '; ' + line,
        roots.flatMap((r) => [
            [fixed, r],
            [r, fixed],
        ]),
    );
}

// Construct a pair in the new variables. A symmetric condition also
// admits the swapped pair, except when its exponential value is negative.
function coordinateSystem(g, level, kind) {
    const [p, q] = g.distinct(2, 2, 5, [4]);
    const [a, b] = g.distinct(2, 0, 5);
    const h = g.nz(-6, 6),
        k = g.nz(-6, 6);
    const log = (base, arg) => 'log_' + base + '(' + arg + ')';
    const power = (base, n) => (n < 0 ? '1/' + base ** -n : base ** n);
    const sum = (u, v, s) => u + ' + ' + v + ' = ' + s + '; ';
    const difference = (u, v, d) => u + ' - ' + v + ' = ' + d;
    const product = (u, v, m) => u + ' * ' + v + ' = ' + m;
    if (kind === 'exp' || kind === 'scale') {
        const r = level === 1 ? q : p;
        const A = p ** a,
            B = r ** b;
        const u = p + '^x',
            v = r + '^y';
        if (level === 1) {
            const second = kind === 'exp' ? difference(u, v, A - B) : difference(p + '^(x+1)', r + '^(y+1)', p * A - r * B);
            return pairTask(sum(u, v, A + B) + second, [[a, b]]);
        }
        const first = sum(u, v, A + B);
        if (kind === 'scale' && level === 3) {
            // (u-A)(u+1)=0. The negative root has no preimage.
            return pairTask(first + p * p + '^x' + (A === 1 ? '' : ' - ' + (A - 1) + ' * ' + u) + ' = ' + A, [[a, b]]);
        }
        const second = kind === 'scale' ? p * p + '^x + ' + p * p + '^y = ' + (A * A + B * B) : level === 2 ? p + '^(x+y) = ' + A * B : 'x + y = ' + (a + b);
        return pairTask(first + second, [
            [a, b],
            [b, a],
        ]);
    }
    if (kind === 'log') {
        const r = level === 1 ? q : p;
        const [i, j] = level === 3 ? [h, k] : [0, 0];
        const u = log(p, lin(i)),
            v = log(r, lin(j, 'y'));
        const first = sum(u, v, a + b);
        if (level === 1) return pairTask(first + difference(u, v, a - b), [[p ** a, r ** b]]);
        return pairTask(first + product(u, v, a * b), [
            [i + p ** a, j + p ** b],
            [i + p ** b, j + p ** a],
        ]);
    }
    if (kind === 'log-square') {
        const i = -a - 1,
            j = b + 1;
        const u = log(p, 'x'),
            v = log(p, 'y');
        const pair = [power(p, i), power(p, j)];
        const first = sum(u, v, i + j);
        if (level === 1) return pairTask(first + difference(u, v, i - j), [pair]);
        const second = level === 2 ? u + '^2 + ' + v + '^2 = ' + (i * i + j * j) : product(log(p * p, 'x'), log(p * p, 'y'), i * j + '/4');
        return pairTask(first + second, [pair, [pair[1], pair[0]]]);
    }
    const t = level === 2 ? 2 : p;
    const [i, j] = g.distinct(2, 0, 3);
    const A = t ** i,
        B = level === 3 ? -b - 1 : level === 2 ? t ** j : b;
    const u = t + '^x',
        v = log(q, level === 2 ? lin(k, 'y') : 'y');
    const first = sum(u, v, A + B);
    if (level === 1) return pairTask(first + difference(u, v, A - B), [[i, q ** B]]);
    const pairs =
        level === 2
            ? [
                  [i, k + q ** B],
                  [j, k + q ** A],
              ]
            : [[i, power(q, B)]];
    return pairTask(first + product(u, v, A * B), pairs);
}

// Pick the two absolute distances from the centers first. An even sum
// and a product fix the unordered pair of distances. A signed product
// fixes their relative signs too. Construct all preimages independently.
function powerSystem(g, level, shifted) {
    const [a, b] = g.distinct(2, 1, 7);
    const h = shifted ? g.nz(-5, 5) : 0,
        k = shifted ? g.nz(-5, 5) : 0;
    const x = h ? '(' + lin(h) + ')' : 'x',
        y = k ? '(' + lin(k, 'y') + ')' : 'y';
    const degree = level === 3 ? 8 : 4;
    const first = x + '^' + degree + ' + ' + y + '^' + degree + ' = ' + (a ** degree + b ** degree);
    const fixed = !shifted && level === 1;
    const linked = shifted && level !== 2;
    const sign = linked ? g.pick([-1, 1]) : 1;
    const second = fixed
        ? 'x^4 - y^4 = ' + (a ** 4 - b ** 4)
        : linked
          ? x + ' ' + y + ' = ' + sign * a * b
          : level === 3
            ? 'x^4 + y^4 = ' + (a ** 4 + b ** 4)
            : x + '^2 ' + y + '^2 = ' + (a * b) ** 2;
    const pairs = [];
    for (const [p, q] of fixed
        ? [[a, b]]
        : [
              [a, b],
              [b, a],
          ]) {
        for (const i of [-1, 1])
            for (const j of [-1, 1]) {
                if (!linked || i * j === sign) pairs.push([h + i * p, k + j * q]);
            }
    }
    return pairTask(first + '; ' + second, pairs);
}

// Construct the boundary values first. In the first two levels the
// discriminant vanishes at h+k²/c, but at h the equation becomes linear.
function parameterTask(g, level, leading) {
    const [h, j] = g.distinct(2, -8, 8, [0]);
    const k = g.int(1, 6);
    const u = '(' + lin(h, 'a') + ')';
    const task = (equation, want, set, key) => ({ op: 'param', task: equation, param: 'a', want, answer: { set }, prompt: msg(key) });
    if (leading) {
        if (level === 3) return task(u + '(' + lin(j, 'a') + ')x^2 + ' + u + 'x = 0', 'infinite-roots', '{' + h + '}', 'generate.tasks.infinite_roots');
        const c = level === 1 ? 1 : g.int(2, 7);
        const eq = u + 'x^2 + ' + 2 * k + 'x + ' + c + ' = 0';
        const boundary = q(h).add(q(k * k).div(c));
        if (level === 1) return task(eq, 'one-root', setText(['{' + h + '}', '{' + boundary + '}']), 'generate.tasks.one_root');
        return task(eq, 'two-roots', setText([iv(null, h, false, false), iv(h, boundary, false, false)]), 'generate.tasks.for_which_are_there_two_roots');
    }
    if (level === 1) return task('(' + lin(j) + ')^2 + ' + u + ' = 0', 'no-roots', iv(h, null, false, false), 'generate.tasks.no_roots');
    if (level === 2) return task(u + 'x = ' + j, 'one-root', setText([iv(null, h, false, false), iv(h, null, false, false)]), 'generate.tasks.one_root');
    return task(
        '(' + lin(j) + ')^2 = ' + u + '^2 - ' + k * k,
        'has-roots',
        setText([iv(null, h - k, false, true), iv(h + k, null, true, false)]),
        'generate.tasks.some_roots',
    );
}

// Build the keys from the turning heights before writing the equation.
// u = x-h. The shifts move the drawing, without changing the branch counts.
function graphTask(g, level, kind) {
    const h = level === 1 ? 0 : g.nz(-6, 6),
        c = g.int(-9, 9),
        k = g.int(1, level === 1 ? 3 : 5);
    const u = h ? '(' + lin(h) + ')' : 'x';
    const right = ' = ' + lin(c, 'a');
    function task(lhs, want, set, key) {
        return { op: 'param', task: lhs + right, param: 'a', want, answer: { set }, prompt: msg(key) };
    }
    if (kind === 'quartic') {
        const lhs = '(' + u + '^2 - ' + k * k + ')^2';
        const peak = c + k ** 4;
        if (level === 1) return task(lhs, 4, iv(c, peak), 'generate.tasks.four_roots');
        if (level === 2) return task(lhs, 3, '{' + peak + '}', 'generate.tasks.three_roots');
        return task(lhs, 'two-roots', setText(['{' + c + '}', iv(peak, null)]), 'generate.tasks.for_which_are_there_two_roots');
    }
    const cubic = kind === 'cubic';
    const lhs = cubic ? u + '^3 - ' + 3 * k * k + u : u + ' + ' + k * k + '/' + u;
    const b = 2 * (cubic ? k ** 3 : k);
    const lo = c - b,
        hi = c + b;
    const between = iv(lo, hi),
        ends = setText(['{' + lo + '}', '{' + hi + '}']),
        outside = setText([iv(null, lo), iv(hi, null)]);
    if (cubic) {
        if (level === 1) return task(lhs, 3, between, 'generate.tasks.three_roots');
        if (level === 2) return task(lhs, 'two-roots', ends, 'generate.tasks.for_which_are_there_two_roots');
        return task(lhs, 'one-root', outside, 'generate.tasks.one_root');
    }
    if (level === 1) return task(lhs, 'no-roots', between, 'generate.tasks.no_roots');
    if (level === 2) return task(lhs, 'one-root', ends, 'generate.tasks.one_root');
    return task(lhs, 'two-roots', outside, 'generate.tasks.for_which_are_there_two_roots');
}

// The answer keys use the endpoint and turning heights of the unshifted
// curve, translated by c. No call to the solver or the graph profiler.
function radicalParameter(g, level, kind) {
    const h = g.int(-7, 7),
        c = g.nz(-8, 8),
        r = g.int(1, 6);
    const u = '(' + lin(h) + ')',
        y = lin(c, 'a');
    function task(lhs, rhs, count, set) {
        const want = count === 4 ? 4 : ['no-roots', 'one-root', 'two-roots'][count];
        const key =
            count === 4
                ? 'generate.tasks.four_roots'
                : ['generate.tasks.no_roots', 'generate.tasks.one_root', 'generate.tasks.for_which_are_there_two_roots'][count];
        return { op: 'param', task: lhs + ' = ' + rhs, param: 'a', want, answer: { set }, prompt: msg(key) };
    }
    if (kind.startsWith('pair-')) {
        const left = 'sqrt' + u,
            right = 'sqrt(' + poly([-1, h + r * r]) + ')';
        const [k, m, b] = g.pick([
            [3, 4, 5],
            [5, 12, 13],
            [6, 8, 10],
        ]);
        // The two roots trace a quarter circle of radius r. The maximum
        // of the weighted sum is br, the two endpoints have heights kr,mr.
        if (kind === 'pair-sum') {
            if (level === 1) return task(left + ' + ' + right, y, 2, '[' + (c + r) + '; ' + c + ' + ' + (r === 1 ? '' : r) + 'sqrt(2))');
            const sum = k + left + ' + ' + m + right;
            if (level === 2) return task(sum, y, 1, setText([iv(c + k * r, c + m * r, true), '{' + (c + b * r) + '}']));
            return task('-' + k + left + ' - ' + m + right, y, 2, iv(c - b * r, c - m * r, false, true));
        }
        if (kind === 'pair-difference') {
            if (level === 1) return task(left + ' - ' + right, y, 1, iv(c - r, c + r, true, true));
            if (level === 2) return task(m + left + ' - ' + k + right, y, 0, setText([iv(null, c - k * r), iv(c + m * r, null)]));
            return task(k + right + ' - ' + b + left, y, 1, iv(c - b * r, c + k * r, true, true));
        }
        const upper = 'sqrt(' + lin(h - r * r) + ')';
        if (level === 1) return task(upper + ' + ' + left, y, 1, iv(c + r, null, true));
        // Rationalization gives an open limit at c. Unequal coefficients
        // give a minimum at height c+mr and an included endpoint at c+br.
        if (level === 2) return task(upper + ' - ' + left, y, 1, iv(c, c + r, false, true));
        return task(b + upper + ' - ' + k + left, y, 2, iv(c + m * r, c + b * r, false, true));
    }
    // u=x-h, y=a-c. Completing the square gives both the turning
    // height and the height at the end of the allowed half-line.
    if (kind === 'inside') {
        const linear = (r === 1 ? '' : r) + u;
        if (level === 1) return task('sqrt(' + y + ' + ' + linear + ')', u, 2, iv(q(c).sub(q(r * r).div(4)), c, false, true));
        if (level === 2) return task('sqrt(' + y + ' - ' + u + '^2)', lin(h - r), 1, setText(['{' + q(c).add(q(r * r).div(2)) + '}', iv(c + r * r, null)]));
        return task('sqrt(' + linear + ' - (' + y + '))', u, 0, iv(q(c).add(q(r * r).div(4)), null));
    }
    if (kind === 'factor') {
        const product = '(' + y + ')' + u;
        // In the first two levels u=0 is fixed. At y=2r the moving
        // root u=y-2r coincides with it. The last level has a pole.
        if (level === 1) return task('sqrt(' + product + ')', u, 2, iv(c, null));
        if (level === 2) return task('sqrt(' + product + ' + ' + r * r + ')', lin(h - r), 2, setText([iv(c + r, c + 2 * r, true), iv(c + 2 * r, null)]));
        return task('sqrt(' + product + ')', lin(h - r), 0, iv(c, c + 4 * r));
    }
    if (kind === 'quartic') {
        const k = level === 1 ? 1 : g.int(2, 5);
        const lhs = 'sqrt(' + y + ' + ' + (k === 1 ? '' : k) + u + '^2)';
        const edge = c - k * r;
        // w=u²-r >= 0 gives a=w²-kw+edge and two signs of u for each w.
        // With the opposite sign condition use 0<=u²<=r instead.
        if (level === 2) return task(lhs, r + ' - ' + u + '^2', 2, iv(edge, c + r * r, true));
        const bottom = q(edge).sub(q(k * k).div(4));
        const rhs = u + '^2 - ' + r;
        if (level === 1) return task(lhs, rhs, 4, iv(bottom, edge, false, true));
        return task(lhs, rhs, 2, setText(['{' + bottom + '}', iv(edge, null)]));
    }
    if (kind === 'line') {
        const k = level === 1 ? 1 : r;
        const root = (k === 1 ? '' : k) + 'sqrt' + u;
        // t=sqrt(u) >= 0, so a=c+k*t-t².
        const top = q(c).add(q(k * k).div(4));
        if (level === 1) return task(root, u + ' + ' + y, 2, iv(c, top, true));
        if (level === 2) return task(root, u + ' + ' + y, 1, setText([iv(null, c), '{' + top + '}']));
        const low = q(c).sub(q(k * k).div(4));
        return task(root, u + ' - (' + y + ')', 0, iv(null, low));
    }
    if (kind === 'arc') {
        const root = 'sqrt(' + r * r + ' - ' + u + '^2)';
        if (level === 1) return task(root, y, 2, iv(c, c + r, true));
        // The upper semicircle meets y=±u+a-c at a tangent for a=c+r√2.
        const top = c + ' + ' + (r === 1 ? '' : r) + 'sqrt(2)';
        if (level === 2) return task(root, y + ' + ' + u, 2, '[' + (c + r) + '; ' + top + ')');
        return task(root, y + ' - ' + u, 1, setText([iv(c - r, c + r, true), '{' + top + '}']));
    }
    const left = 'sqrt(' + u + '^2 - ' + r * r + ')';
    if (level === 1) return task(left, y, 2, iv(c, null, true));
    if (level === 2) return task('sqrt(' + u + '^2 + ' + r * r + ')', y + ' + ' + u, 1, iv(c, null));
    return task(left, y + ' + ' + u, 0, setText([iv(null, c - r), iv(c, c + r, true)]));
}

// Generate boundaries directly. Write u=x-h and t=sqrt(u), t>=0.
function rootInequality(g, level, kind) {
    const h = g.int(-9, 9),
        p = g.int(2, 6),
        r = p + g.int(1, 4);
    const u = '(' + lin(h) + ')',
        root = 'sqrt' + u;
    const task = (expression, ...parts) => ({ op: 'ineq', task: expression, answer: { set: setText(parts) }, prompt: msg('generate.tasks.solve_inequality') });
    if (kind === 'sign') {
        // u²-u-p(p-1) has one nonnegative root, p.
        const c = p * (p - 1),
            lhs = 'sqrt(' + lin(h - c) + ')';
        if (level === 1) return task(lhs + ' > ' + u, iv(h - c, h + p, true));
        if (level === 2) return task(lhs + ' <= ' + u, iv(h + p, null, true));
        const radius = 2 * p - 1;
        return task('sqrt(' + u + '^2 - ' + radius ** 2 + ') >= ' + lin(h + 1), iv(null, h - radius, false, true), iv(h + (radius ** 2 + 1) / 2, null, true));
    }
    if (kind === 'pair') {
        const right = (d) => 'sqrt(' + poly([-1, h + d]) + ')';
        if (level === 1) return task(root + ' <= ' + right(2 * r), iv(h, h + r, true, true));
        // The circle meets the sum line at (p,r) and (r,p).
        // The difference is strictly increasing on the whole arc.
        const other = right(p * p + r * r);
        if (level === 2) return task(root + ' + ' + other + ' >= ' + (p + r), iv(h + p * p, h + r * r, true, true));
        return task(root + ' - ' + other + ' < ' + (p - r), iv(h, h + p * p, true));
    }
    if (kind === 'product') {
        const d = g.int(1, p * p - 1),
            c = level === 1 ? r : level === 2 ? p * p - d : p * p + d;
        const lhs = u + ' sqrt(' + lin(h - c) + ')';
        if (level === 1) return task(lhs + ' >= 0', '{' + (h - c) + '}', iv(h, null, true));
        if (level === 2) return task(lhs + ' >= ' + p + u, iv(h - c, h, true, true), iv(h + d, null, true));
        return task(lhs + ' < ' + p + u, iv(h - d, h));
    }
    if (kind === 'fraction') {
        if (level === 1) return task(p + ' / ' + root + ' <= 1', iv(h + p * p, null, true));
        if (level === 2) return task('(' + root + ' - ' + p + ') / (' + root + ' - ' + r + ') <= 0', iv(h + p * p, h + r * r, true));
        // Beyond the pole the condition becomes (t-r)(t+p)<=0.
        return task(r - p + ' ' + root + ' / (' + lin(h + p * r) + ') >= 1', iv(h + p * r, h + r * r, false, true));
    }
    if (level === 1) return task('sqrt(' + root + ' + ' + p + ') <= ' + r, iv(h, h + (r * r - p) ** 2, true, true));
    // t(t-2p)>=0 leaves the isolated point t=0 as well as t>=2p.
    if (level === 2)
        return task('sqrt(' + u + ' - ' + 2 * p + root + ') <= sqrt(' + (r * r - p * p) + ')', '{' + h + '}', iv(h + 4 * p * p, h + (p + r) ** 2, true, true));
    return task('sqrt(' + u + ' - ' + 2 * r + root + ' + ' + r * r + ') > ' + p, iv(h, h + (r - p) ** 2, true), iv(h + (r + p) ** 2, null));
}

// Set u = x-h. The sign of log(u) changes at u=1. When both
// logarithms occur, use t=log_p(u) to prescribe the endpoints.
function baseTask(g, level, kind) {
    const h = g.int(-9, 9),
        p = g.int(3, 7),
        r = p + g.int(1, 4);
    const u = '(' + lin(h) + ')',
        v = '(' + lin(h - p) + ')';
    const L = 'log_' + u,
        P = 'log_' + p + u,
        R = L + '(' + p + ')';
    const shift = (a, b = 1) => q(a).div(q(b)).add(q(h));
    const power = u + '^(' + P + ')',
        reciprocal = L + '(' + p * p + ') + log_' + p * p + u;
    const inequality = (task, ...parts) => ({ op: 'ineq', task, answer: { set: setText(parts) }, prompt: msg('generate.tasks.solve_inequality') });
    const equation = (task, ...roots) => ({ op: 'solve', task, answer: { roots: roots.map(qs) }, prompt: SOLVE });
    const below = iv(h, h + 1);
    if (kind === 'log') {
        if (level === 1) return inequality(L + '(' + p * p + ') <= 2', below, iv(h + p, null, true));
        if (level === 2) return inequality(R + ' >= -1', iv(h, shift(1, p), false, true), iv(h + 1, null));
        // u² - u - p(p-1) = (u-p)(u+p-1).
        return inequality(L + '(' + lin(h - p * (p - 1)) + ') > 2', iv(h + 1, h + p));
    }
    if (kind === 'compare') {
        if (level === 1) return inequality(L + v + ' > ' + L + '(2' + u + ')', iv(h + 1, h + p));
        if (level === 2) return inequality(L + '(' + poly([-1, h + p]) + ') <= ' + L + u, below, iv(shift(p, 2), h + p, true));
        // The first base is larger than the second. With positive
        // numerator this wins only when the smaller base is below one.
        return inequality(R + ' > log_(' + lin(h + p) + ')(' + p + ')', iv(h + p, h + p + 1));
    }
    if (kind === 'inverse') {
        if (level === 1) return inequality('(' + R + ' - 1) / (' + R + ' + 1) > 0', iv(shift(1, p), h + 1), iv(h + 1, h + p));
        if (level === 2) return inequality(R + ' + ' + P + ' > 2', iv(h + 1, h + p), iv(h + p, null));
        return inequality(reciprocal + ' >= 5/2', iv(h + 1, h + p, false, true), iv(h + p ** 4, null, true));
    }
    if (kind === 'power') {
        if (level === 1) return inequality(u + '^(' + lin(h + p) + ') >= 1', iv(h, h + 1, false, true), iv(h + p, null, true));
        if (level === 2) return inequality(u + '^(' + u + '^2) < ' + u + '^(' + (p + r) + u + ' - ' + p * r + ')', below, iv(h + p, h + r));
        return inequality('(' + u + '^2 + 1)^' + u + ' > ' + (p * p + 1) + '^' + u, iv(h - p, h), iv(h + p, null));
    }
    if (kind === 'surd') {
        // t²=2 or t²±3t+1=0. Negative t reverses the order when
        // clearing the denominator in t+1/t.
        const b = g.pick([2, 3, 5, 7]);
        const at = (e) => (h ? h + ' + ' : '') + b + '^(' + e + ')';
        const sum = L + '(' + b + ') + log_' + b + u;
        if (level === 1) return inequality(u + '^(log_' + b + u + ') <= ' + b * b, '[' + at('-sqrt(2)') + '; ' + at('sqrt(2)') + ']');
        if (level === 2) return inequality(sum + ' >= 3', '(' + (h + 1) + '; ' + at('(3-sqrt(5))/2') + ']', '[' + at('(3+sqrt(5))/2') + '; +inf)');
        return inequality(sum + ' <= -3', '(' + h + '; ' + at('(-3-sqrt(5))/2') + ']', '[' + at('(-3+sqrt(5))/2') + '; ' + (h + 1) + ')');
    }
    // With t=log_p u the differences become t²-4, (t+1)(t-2)
    // and (t-1)(t-2), respectively.
    if (kind === 'exponent') {
        if (level === 1) return inequality(power + ' < ' + p ** 4, iv(shift(1, p * p), h + p * p));
        if (level === 2) return inequality(power + ' >= ' + p * p + u, iv(h, shift(1, p), false, true), iv(h + p * p, null, true));
        return inequality(power + ' <= ' + u + '^3 / ' + p * p, iv(h + p, h + p * p, true, true));
    }
    if (level === 1) return equation(u + '^(' + lin(h + p) + ') = 1', h + 1, h + p);
    if (level === 2) return equation(reciprocal + ' = 5/2', h + p, h + p ** 4);
    return equation(power + ' = ' + p * p + u, shift(1, p), h + p * p);
}

// Separate the arithmetic of a quadratic from the sign chart and from
// the inverse map. Keys are constructed from chosen roots and intervals.
function quadraticPractice(g, level, kind) {
    const [m, n] = g.distinct(2, 1, 9);
    const h = g.nz(-9, 9),
        scale = g.pick([2, 3, 5, 7]);
    const radicands = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21];
    const p = g.pick(radicands),
        s = g.pick(radicands.filter((d) => d !== p));
    const root = (d) => 'sqrt(' + d + ')';
    const equation = (expr, ...roots) => ({ op: 'solve', task: expr + ' = 0', answer: { roots: roots.map(String) }, prompt: SOLVE });
    const inequality = (task, set) => ({ op: 'ineq', task, answer: { set }, prompt: msg('generate.tasks.solve_inequality') });
    if (kind === 'work') {
        if (level === 1) return equation(poly(fromRoots([h, h], -scale)), h);
        if (level === 2) {
            const a = q(-m).div(q(scale)),
                b = q(n).div(q(scale + 1));
            return equation(poly(fromRoots([a, b], g.pick([-1, 1]))), a, b);
        }
        const expr = poly([scale * scale, -2 * h * scale, h * h - p]);
        return equation(expr, ...['-', '+'].map((sign) => '(' + h + sign + root(p) + ')/' + scale));
    }
    if (kind === 'surd') {
        if (level === 1) return equation('x^2 - 2' + root(p) + 'x' + sumTail(p - m * m), root(p) + '-' + m, root(p) + '+' + m);
        if (level === 2) {
            const b = m * p + n;
            return equation(root(p) + 'x^2 - ' + (m * p + b) + 'x + ' + m * b + root(p), m + '*' + root(p), b + '/' + root(p));
        }
        return equation('x^2 - (' + root(p) + '+' + root(s) + ')x + ' + root(p * s), root(p), root(s));
    }
    if (kind === 'work-ineq') {
        if (level === 1) return inequality(poly(fromRoots([h, h], -scale)) + ' >= 0', '{' + h + '}');
        if (level === 2)
            return inequality(
                poly([-scale, 2 * scale * h, scale * (p - h * h)]) + ' <= 0',
                '(-inf; ' + h + '-' + root(p) + '] U [' + h + '+' + root(p) + '; +inf)',
            );
        return inequality('x^2 - 2' + root(p) + 'x' + sumTail(p - s) + ' < 0', '(' + root(p) + '-' + root(s) + '; ' + root(p) + '+' + root(s) + ')');
    }
    // For negative k, x+k/x is strictly increasing on each side of zero.
    // For positive k, only the larger of the two chosen t values is in range.
    const inverse = (t, k) => ['-', '+'].map((sign) => '(' + t + sign + 'sqrt((' + t + ')^2' + sumTail(-4 * k) + '))/2');
    if (kind === 'inverse') {
        const a = m,
            b = m + n,
            k = a * b;
        if (level === 1) return inequality('x + ' + k + '/x < ' + (a + b), '(-inf; 0) U (' + a + '; ' + b + ')');
        if (level === 2) return inequality('x - ' + k + '/x >= ' + (b - a), '[' + -a + '; 0) U [' + b + '; +inf)');
        const t = Math.ceil(2 * Math.sqrt(k)) + ' + ' + root(p);
        const [l, r] = inverse(t, k);
        return inequality('x + ' + k + '/x >= ' + t, '(0; ' + l + '] U [' + r + '; +inf)');
    }
    if (level === 1) {
        if (kind === 'reciprocal') {
            const a = m,
                b = m + n,
                k = a * b;
            return equation(poly([1, -(1 + a + b), a + b + 2 * k, -(1 + a + b) * k, k * k]), a, b);
        }
        const a = m + n + 1,
            k = a * a;
        const l = '(' + 3 * a + '-' + a + '*sqrt(5))/2',
            r = '(' + 3 * a + '+' + a + '*sqrt(5))/2';
        const expr = poly([scale, -5 * a * scale, 8 * k * scale, -5 * a * k * scale, k * k * scale]);
        return inequality(expr + ' < 0', '(' + l + '; ' + a + ') U (' + a + '; ' + r + ')');
    }
    const k = (level === 2 ? 1 : -1) * (m + 1);
    const center = level === 2 ? Math.ceil(2 * Math.sqrt(k)) : n;
    const d = level === 2 ? g.pick([2, 3, 5, 6, 7, 10, 11, 13]) : p;
    const expr = poly([1, -2 * center, center ** 2 - d + 2 * k, -2 * center * k, k * k]);
    const [a, b] = inverse(center + '-' + root(d), k);
    const [c, e] = inverse(center + '+' + root(d), k);
    if (kind === 'reciprocal') return level === 2 ? equation(expr, c, e) : equation(expr, a, c, b, e);
    return inequality(expr + ' <= 0', level === 2 ? '[' + c + '; ' + e + ']' : '[' + a + '; ' + c + '] U [' + b + '; ' + e + ']');
}

// Build the triples first. The keys do not depend on the elimination
// order or on the polynomial solver used to check a student's work.
function tripleTask(g, level, kind) {
    const vars = ['x', 'y', 'z'];
    const task = (rows, points) => ({ ...pairTask(rows.join('; '), points), vars });
    const [m, n, p] = g.distinct(3, 1, 8);
    const [a, b, c] = g.distinct(3, -7, 7, [0]);
    const d = g.pick([2, 3, 5, 6, 7, 10, 11, 13]);
    const root = 'sqrt(' + d + ')';
    const conjugates = [a + ' - ' + root, a + ' + ' + root];
    const square = (v, h) => (h ? '(' + lin(h, v) + ')^2' : v + '^2');
    if (kind === 'domain') {
        if (level === 1)
            return task(
                ['(' + lin(a) + ')(' + lin(b) + ')/(' + lin(a) + ') = 0', 'y+z = ' + (m + n), 'yz = ' + m * n],
                [
                    [b, m, n],
                    [b, n, m],
                ],
            );
        const sum = m + n + p,
            pair = m * n + m * p + n * p,
            product = m * n * p;
        const first = level === 2 ? '(x+y+z - ' + sum + ')/(' + lin(m) + ') = 0' : 'x+y+z = ' + sum;
        const last = level === 2 ? 'xyz = ' + product : '(xyz - ' + product + ')/(x+y - ' + (m + n) + ') = 0';
        const points = [
            [m, n, p],
            [m, p, n],
            [n, m, p],
            [n, p, m],
            [p, m, n],
            [p, n, m],
        ].filter(([x, y]) => (level === 2 ? x !== m : x + y !== m + n));
        return task([first, 'xy+xz+yz = ' + pair, last], points);
    }
    if (kind === 'vieta' || kind === 'newton') {
        const repeat = kind === 'vieta' && level === 2;
        const irr = level === 3;
        const [x, y, z] = repeat ? [a, a, b] : [a, b, c];
        const roots = irr ? [b, ...conjugates] : [x, y, z];
        const sum = irr ? b + 2 * a : x + y + z;
        const product = irr ? b * (a * a - d) : x * y * z;
        const pair = irr ? 2 * a * b + a * a - d : x * y + x * z + y * z;
        const squares = irr ? b * b + 2 * (a * a + d) : x * x + y * y + z * z;
        const cubes = irr ? b ** 3 + 2 * a ** 3 + 6 * a * d : x ** 3 + y ** 3 + z ** 3;
        const orders = repeat
            ? [
                  [a, a, b],
                  [a, b, a],
                  [b, a, a],
              ]
            : [
                  [0, 1, 2],
                  [1, 0, 2],
                  [2, 0, 1],
                  [0, 2, 1],
                  [1, 2, 0],
                  [2, 1, 0],
              ].map((order) => order.map((i) => roots[i]));
        return task(
            [
                'x+y+z = ' + sum,
                kind === 'vieta' ? 'xy+xz+yz = ' + pair : 'x^2+y^2+z^2 = ' + squares,
                kind === 'newton' && level > 1 ? 'x^3+y^3+z^3 = ' + cubes : 'xyz = ' + product,
            ],
            orders,
        );
    }
    if (kind === 'products') {
        const scale = level === 3 ? d : 1;
        const [x, y, z] = level === 1 ? [m, n, p] : [m, -n, p];
        const points = [1, -1].map((sign) => [x, y, z].map((v) => (scale === 1 ? sign * v : sign * v + '*' + root)));
        return task(['xy = ' + x * y * scale, 'xz = ' + x * z * scale, 'yz = ' + y * z * scale], points);
    }
    if (kind === 'powers') {
        const [h, j, k] = level === 2 ? [a, b, c] : [0, 0, 0];
        const odd = level === 3;
        const u = odd ? 'x^3' : square('x', h),
            v = square('y', j),
            w = square('z', k);
        const x = odd ? a ** 3 : m * m,
            y = n * n,
            z = p * p;
        const points = [];
        for (const t of odd ? [a] : [h - m, h + m]) for (const r of [j - n, j + n]) for (const s of [k - p, k + p]) points.push([t, r, s]);
        return task([u + ' + ' + v + ' = ' + (x + y), v + ' + ' + w + ' = ' + (y + z), u + ' + ' + w + ' = ' + (x + z)], points);
    }
    if (kind === 'spheres') {
        const height = level === 1 ? p * p : level === 2 ? 0 : d;
        const center = level === 3 ? a : 0;
        const z = square('z', center);
        const sphere = (u, v) => [square('x', u), square('y', v), z].join(' + ') + ' = ' + ((b - u) ** 2 + (c - v) ** 2 + height);
        const values = level === 1 ? [-p, p] : level === 2 ? [0] : conjugates;
        return task(
            [sphere(0, 0), sphere(m, 0), sphere(0, n)],
            values.map((val) => [b, c, val]),
        );
    }
    if (level === 1)
        return task(
            ['x+y = ' + (m + n), 'xy = ' + m * n, 'x-y+z = ' + a],
            [
                [m, n, a - m + n],
                [n, m, a - n + m],
            ],
        );
    const k = level === 2 ? 1 : d;
    const points = [];
    for (const [x, y] of [
        [m, n],
        [n, m],
    ])
        for (const sign of [-1, 1]) {
            const val = (t) => (k === 1 ? t : t + '*' + root);
            points.push([val(sign * x), val(sign * y), val(-sign * (x + y))]);
        }
    return task(['x+y+z = 0', 'x^2+y^2 = ' + (m * m + n * n) * k, 'xy = ' + m * n * k], points);
}

// Symmetric tasks start from a known multiset. In particular, changing
// the signs of both the sum and product negates every coordinate.
function symmetricTask(g, level, kind) {
    const vars = ['x', 'y', 'z'];
    const task = (rows, points) => ({ ...pairTask(rows.join('; '), points), vars });
    // The sign family needs S² < 4P. With three distinct sides of a
    // triangle the opposite sign of Q then gives just one real root:
    // t²-St+P stays positive. No extra real order is hidden in the key.
    const [r, s, t0] = g.distinct(3, 1, 8);
    const [a, b, c] = kind === 'signs' ? [r + s, s + t0, t0 + r] : [r, s, t0];
    const sum = a + b + c,
        pairs = a * b + a * c + b * c,
        product = a * b * c;
    const S = 'x+y+z',
        P = 'xy+xz+yz',
        Q = 'xyz';
    const known = [S + ' = ' + sum, P + ' = ' + pairs, Q + ' = ' + product];
    const orders = (x, y, z) => [
        [x, y, z],
        [x, z, y],
        [y, x, z],
        [y, z, x],
        [z, x, y],
        [z, y, x],
    ];
    const points = orders(a, b, c);
    const power = (d, values = [a, b, c]) => vars.map((v) => v + '^' + d).join(' + ') + ' = ' + values.reduce((s, v) => s + v ** d, 0);
    if (kind === 'high') return task([known[0], power(2), power(2 + 2 * level)], points);
    if (kind === 'identities') {
        const identity = [
            '(x+y)(y+z)(z+x) = ' + (a + b) * (b + c) * (c + a),
            '(xy)^2+(xz)^2+(yz)^2 = ' + ((a * b) ** 2 + (a * c) ** 2 + (b * c) ** 2),
            '1/x+1/y+1/z = ' + pairs + '/' + product,
        ];
        return task([...known.slice(0, 2), identity[level - 1]], points);
    }
    if (kind === 'mixed') {
        if (level === 1)
            return task([S + '+' + P + ' = ' + (sum + pairs), P + '+' + Q + ' = ' + (pairs + product), S + '+' + Q + ' = ' + (sum + product)], points);
        if (level === 2)
            return task([known[0], '(x+1)(y+1)(z+1) = ' + (a + 1) * (b + 1) * (c + 1), '(x-1)(y-1)(z-1) = ' + (a - 1) * (b - 1) * (c - 1)], points);
        const k = g.int(2, 5);
        return task(
            [
                k + '(' + S + ')+' + P + ' = ' + (k * sum + pairs),
                k + '(' + P + ')-' + Q + ' = ' + (k * pairs - product),
                S + '+' + k + Q + ' = ' + (sum + k * product),
            ],
            points,
        );
    }
    if (kind === 'signs') {
        if (level !== 1) known[0] = '(' + S + ')^2 = ' + sum * sum;
        if (level !== 2) known[2] = '(' + Q + ')^2 = ' + product * product;
        return task(known, level === 3 ? [...points, ...orders(-a, -b, -c)] : points);
    }
    if (kind === 'coupled') {
        const d = level === 3 ? g.pick([2, 3, 5, 6, 7]) : 1;
        const x = a,
            y = level === 1 ? b : -b,
            z = c;
        const u = x * y * d,
            v = x * z * d,
            w = y * z * d;
        const rows =
            level === 1
                ? ['x(y+z) = ' + (u + v), 'y(x+z) = ' + (u + w), 'z(x+y) = ' + (v + w)]
                : ['xy-xz = ' + (u - v), 'xz-yz = ' + (v - w), 'xy+xz+yz = ' + (u + v + w)];
        return task(
            rows,
            [1, -1].map((sign) => [x, y, z].map((v) => (d === 1 ? sign * v : sign * v + '*sqrt(' + d + ')'))),
        );
    }
    const t = g.int(1, 20);
    const roots = level === 1 ? [t, t, t] : level === 2 ? [0, b, c] : [a, b, c];
    const values = (v) => (v ? [-v, v] : [0]);
    const signed = [];
    for (const [x, y, z] of level === 1 ? [roots] : orders(...roots))
        for (const u of values(x)) for (const v of values(y)) for (const w of values(z)) signed.push([u, v, w]);
    return task(
        [2, 4, 6].map((d) => power(d, roots)),
        signed,
    );
}

function sumTail(v) {
    return v === 0 ? '' : v > 0 ? ' + ' + v : ' - ' + -v;
}

// Start with a cubic in t whose exact roots are known, then set x=s+ht.
// Reflecting t negates the constant term and reverses the ordered key.
function cubicPractice(g, level, kind) {
    const single = kind === 'cardano' || ((kind === 'signs' || kind === 'line') && level === 1);
    const reflection = g.pick([-1, 1]);
    const s = level === 1 ? 0 : g.nz(-7, 7);
    const h = level === 3 ? 3 * g.int(1, 3) : g.int(1, 8);
    const p = single && level === 3 ? 3 : -3;
    const B = single ? g.pick([3, 4, 5, 6, 8, 10]) : null;
    const p1 = p * h * h,
        c = -reflection * (single ? 2 * B * h ** 3 : level === 3 ? (2 * h ** 3) / 3 : h ** 3);
    const coeffs = [1, -3 * s, 3 * s * s + p1, c - s ** 3 - p1 * s];
    const lhs = poly(coeffs);
    let keys;
    if (single) {
        const radical = 'sqrt(' + (B * B + (p === 3 ? 1 : -1)) + ')';
        keys = ['cbrt(' + B + '+' + radical + ')+cbrt(' + B + '-' + radical + ')'];
    } else if (level === 3) {
        keys = ['+2*pi', '-2*pi', ''].map((shift) => '2*cos((acos(1/3)' + shift + ')/3)');
    } else {
        keys = ['-2*cos(2*pi/9)', '-2*cos(4*pi/9)', '2*cos(pi/9)'];
    }
    if (reflection < 0) keys.reverse();
    const roots = keys.map((k) => (s ? s + (reflection < 0 ? ' - ' : ' + ') : reflection < 0 ? '-' : '') + h + '*(' + k + ')');
    if (kind === 'signs') {
        const outer = g.pick([true, false]);
        const closed = g.pick([true, false]);
        const op = (outer ? '>' : '<') + (closed ? '=' : '');
        const L = closed ? '[' : '(',
            R = closed ? ']' : ')';
        const [x, y, z] = roots;
        const intervals = outer
            ? single
                ? [L + x + '; +inf)']
                : [L + x + '; ' + y + R, L + z + '; +inf)']
            : single
              ? ['(-inf; ' + x + R]
              : ['(-inf; ' + x + R, L + y + '; ' + z + R];
        return { op: 'ineq', task: lhs + ' ' + op + ' 0', answer: { set: setText(intervals) }, prompt: msg('generate.tasks.solve_inequality') };
    }
    if (kind === 'line') {
        const a = g.nz(-4, 4),
            b = g.nz(-5, 5);
        return pairTask(
            'y = ' + poly([a, b]) + '; y = ' + poly([1, -3 * s, coeffs[2] + a, coeffs[3] + b]),
            roots.map((x) => [x, a + '*(' + x + ')' + (b < 0 ? '' : '+') + b]),
        );
    }
    if (kind === 'triple') {
        const points = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) points.push([roots[i], roots[j], roots[3 - i - j]]);
        const rows = ['x+y+z = ' + 3 * s, 'xy+xz+yz = ' + coeffs[2], 'xyz = ' + -coeffs[3]];
        if (level === 2) rows[1] = 'x^2+y^2+z^2 = ' + (9 * s * s - 2 * coeffs[2]);
        if (level === 3) rows[2] = 'x^3+y^3+z^3 = ' + (27 * s ** 3 - 9 * s * coeffs[2] - 3 * coeffs[3]);
        return { ...pairTask(rows.join('; '), points), vars: ['x', 'y', 'z'] };
    }
    return { op: 'solve', task: lhs + ' = 0', answer: { roots }, prompt: SOLVE };
}

// Construct the keys with the elementary rules, without calling the solver.
// At the chosen argument m the radical is b and the exponential is 1.
function derivativeTask(g, level, which) {
    const a = g.nz(-5, 5),
        b = g.int(1, 7),
        c = g.nz(-6, 6),
        k = g.int(2, 6);
    const linear = poly([a, c]);
    const square = poly([1, 0, b]);
    const e = expTerm(1, a);
    const sin = 'sin(' + kx(k) + ')',
        cos = 'cos(' + kx(k) + ')';
    const make = (task, expr, fields = {}, prompt = msg('generate.tasks.find_derivative')) => ({ op: 'diff', task, answer: { expr }, ...fields, prompt });
    if (which === 'product') {
        if (level === 1) return make('(' + linear + ')(' + square + ')', poly([3 * a, 2 * c, a * b]));
        if (level === 2) return make('(' + square + ')*' + sin, '2x*' + sin + ' + ' + k + '(' + square + ')*' + cos);
        return make(
            e + '*' + sin,
            e +
                '*(' +
                sum([
                    [a, sin],
                    [k, cos],
                ]) +
                ')',
        );
    }
    if (which === 'quotient') {
        if (level === 1) {
            const t = a * b === c ? c + 1 : c;
            return make('(' + poly([a, t]) + ')/(x+' + b + ')', a * b - t + '/(x+' + b + ')^2');
        }
        if (level === 2) return make('(' + linear + ')/(' + square + ')', '(' + poly([-a, -2 * c, a * b]) + ')/(' + square + ')^2');
        return make(sin + '/(' + square + ')', '(' + k + '(' + square + ')*' + cos + '-2x*' + sin + ')/(' + square + ')^2');
    }
    if (which === 'chain') {
        if (level === 1) return make('sin(' + linear + ')', kx(a, 'cos(' + linear + ')'));
        const inner = poly([k, 0, b]);
        if (level === 2) return make('ln(' + inner + ')', 2 * k + 'x/(' + inner + ')');
        return make('e^(sin(' + linear + '))', kx(a, 'cos(' + linear + ')') + '*e^(sin(' + linear + '))');
    }
    if (which === 'higher') {
        const n = level === 1 ? 2 : 3;
        const higher = (task, expr) => make(task, expr, { order: n }, msg('generate.tasks.higher', { n }));
        if (level === 1) return higher(poly([a, c, b, 0, k]), poly([12 * a, 6 * c, 2 * b]));
        if (level === 2)
            return higher(
                sum([
                    [c, sin],
                    [b, cos],
                ]),
                sum([
                    [b * k ** 3, sin],
                    [-c * k ** 3, cos],
                ]),
            );
        return higher('(' + linear + ')*' + e, '(' + poly([a ** 4, (c + 3) * a ** 3]) + ')*' + e);
    }
    if (which === 'partial') {
        const v = level === 1 ? 'y' : level === 2 ? 'x' : 'z';
        const partial = (task, expr) => make(task, expr, { kind: 'partial', v }, msg('generate.tasks.partial', { v }));
        if (level === 1)
            return partial(
                sum([
                    [a, 'x^2 y'],
                    [b, 'y^3'],
                    [c, 'x'],
                ]),
                sum([
                    [a, 'x^2'],
                    [3 * b, 'y^2'],
                ]),
            );
        if (level === 2)
            return partial(
                kx(a, 'x^2 y') + ' + ' + b + 'sin(' + kx(k, 'xy') + ')',
                sum([
                    [2 * a, 'xy'],
                    [b * k, 'y*cos(' + kx(k, 'xy') + ')'],
                ]),
            );
        return partial(
            sum([
                [a, 'xy*e^(' + kx(k, 'z') + ')'],
                [b, 'z^2'],
                [c, 'x^2'],
            ]),
            sum([
                [a * k, 'xy*e^(' + kx(k, 'z') + ')'],
                [2 * b, 'z'],
            ]),
        );
    }
    const m = g.nz(-5, 5),
        tangent = which === 'tangent';
    const at = (task, value, slope) =>
        make(
            task,
            tangent ? poly([slope, q(value).sub(q(slope).mul(m))]) : qs(slope),
            { at: m, kind: which },
            msg(tangent ? 'generate.tasks.tangent' : 'generate.tasks.slope', { m }),
        );
    if (level === 1) return at(poly([a, b, c]), a * m * m + b * m + c, 2 * a * m + b);
    if (level === 2) return at('sqrt(' + poly([a, b * b - a * m]) + ')', b, q(a).div(2 * b));
    return at('x*e^(' + poly([a, -a * m]) + ')', m, 1 + a * m);
}

// Construct the answers from factorisation, growth orders and Taylor
// coefficients. The input retains removable holes and the direction.
function limitTask(g, level, kind) {
    const a = g.int(1, 7),
        b = g.int(1, 8),
        k = g.nz(-7, 7),
        m = g.nz(-7, 7);
    const angle = kx(a);
    const task = (expr, value, at = 0, side) => {
        const target = (at === 'inf' ? '∞' : at === '-inf' ? '−∞' : String(at)) + (side === 'left' ? '⁻' : side === 'right' ? '⁺' : '');
        return {
            op: 'limit',
            task: expr,
            at: String(at),
            ...(side ? { side } : {}),
            answer: { value: String(value) },
            prompt: msg('generate.tasks.find_limit_as_x', { r: target }),
        };
    };
    const ratio = (p, r) => qs(q(p).div(r));
    if (kind === 'cancel') {
        if (level === 1) return task('(' + poly([k, 0, -k * m * m]) + ')/(' + lin(m) + ')', 2 * k * m, m);
        if (level === 2) return task('(' + poly([k, 0, 0, -k * m ** 3]) + ')/(' + lin(m) + ')', 3 * k * m * m, m);
        return task('(' + poly(fromRoots([m, m, m + a], k)) + ')/(' + lin(m) + ')^2', -k * a, m);
    }
    if (kind === 'root') {
        if (level === 1) return task('(sqrt(' + poly([k, b * b]) + ')-' + b + ')/x', ratio(k, 2 * b));
        if (level === 2) return task('(sqrt(' + poly([a, b * b]) + ')-sqrt(' + poly([-a, b * b]) + '))/x', ratio(a, b));
        return task('sqrt(' + poly([a * a, k, b]) + ')-' + angle, ratio(k, 2 * a), 'inf');
    }
    if (kind === 'infinity') {
        if (level === 1) return task('(' + poly([k, a, m]) + ')/(' + poly([b, 0, -a]) + ')', ratio(k, b), 'inf');
        if (level === 2) return task('(' + poly([k, m]) + ')/sqrt(' + poly([b * b, 0, a]) + ')', ratio(-k, b), '-inf');
        return task('(' + poly([k, 0, a, b]) + ')/(' + poly([m, 0, -a]) + ')', k * m > 0 ? '-inf' : 'inf', '-inf');
    }
    if (kind === 'equiv') {
        if (level === 1) return task('sin(' + kx(k) + ')/sin(' + kx(b) + ')', ratio(k, b));
        if (level === 2) return task('(1-cos(' + angle + '))/(' + kx(b) + '^2)', ratio(a * a, 2 * b));
        return task('ln(' + poly([k, 1]) + ')/tan(' + kx(b) + ')', ratio(k, b));
    }
    if (kind === 'power') {
        if (level === 1) return task('(1+' + a + '/x)^(' + kx(b) + ')', 'e^' + a * b, 'inf');
        if (level === 2) return task('(' + poly([k, 1]) + ')^(' + b + '/x)', 'e^(' + k * b + ')');
        return task('cos(' + angle + ')^(' + b + '/x^2)', 'e^(' + ratio(-b * a * a, 2) + ')');
    }
    if (kind === 'hopital') {
        if (level === 1) return task('(e^(' + kx(k) + ')-1)/sin(' + kx(b) + ')', ratio(k, b));
        if (level === 2) return task('(e^(' + angle + ')-1-' + angle + ')/(' + kx(b) + '^2)', ratio(a * a, 2 * b));
        return task('(' + angle + '-sin(' + angle + '))/(' + kx(b) + '^3)', ratio(a ** 3, 6 * b));
    }
    if (kind === 'sides') {
        const side = g.pick(['left', 'right']),
            sign = side === 'left' ? -1 : 1;
        if (level === 1) return task(k + '/(' + lin(m) + ')', k * sign > 0 ? 'inf' : '-inf', m, side);
        const f = k + '*abs(' + lin(m) + ')/(' + lin(m) + ')';
        return level === 2 ? task(f, k * sign, m, side) : task(f, 'dne', m);
    }
    if (kind === 'squeeze') {
        if (level === 1) return task('(' + lin(m) + ')^2*sin(' + a + '/(' + lin(m) + '))', 0, m);
        if (level === 2) return task('cos(' + b + '/(' + lin(m) + '))', 'dne', m);
        return task('(' + kx(k) + '+sin(' + angle + '))/(' + kx(b) + ')', ratio(k, b), 'inf');
    }
    if (kind === 'growth') {
        if (level === 1) return task('x^' + a + '*ln(' + kx(b) + ')', 0, 0, 'right');
        if (level === 2) return task('x^' + a + '/e^(' + kx(b) + ')', 0, 'inf');
        return task('(' + angle + ')^(' + kx(b) + ')', 1, 0, 'right');
    }
    const t = '(' + angle + ')',
        den = '(' + kx(b) + '^';
    if (level === 1) return task('(sin' + t + '-' + angle + '+' + t + '^3/6)/' + den + '5)', ratio(a ** 5, 120 * b));
    if (level === 2) return task('(1-cos' + t + '-' + t + '^2/2+' + t + '^4/24)/' + den + '6)', ratio(a ** 6, 720 * b));
    return task('(sin' + t + '-' + angle + '+' + t + '^3/6-' + t + '^5/120)/' + den + '7)', ratio(-(a ** 7), 5040 * b));
}

// Build both the integrand and a primitive (or two endpoint values)
// algebraically. No call to the integrator is needed for the answer key.
function integralTask(g, level, kind) {
    const k = g.nz(-8, 8),
        a = g.int(1, 6),
        b = g.int(1, 7),
        m = g.int(2, 5);
    const anti = (task, expr) => ({ op: 'integrate', task, answer: { expr }, prompt: msg('generate.tasks.find_antiderivative') });
    const definite = (task, lo, hi, value) => ({
        op: 'integral',
        task,
        bounds: [String(lo), String(hi)],
        answer: { value: String(value) },
        prompt: msg('generate.tasks.compute_integral_from_to', { a: lo, b: hi }),
    });
    const quadratic = '(' + poly([1, 0, b]) + ')',
        ax = kx(a),
        s = 'sin(' + ax + ')',
        c = 'cos(' + ax + ')',
        e = expTerm(1, a);
    const scaled = (factor, term) => sum([[factor, term]]);
    if (kind === 'sub') {
        if (level === 1) return anti(kx(2 * k * m) + quadratic + '^' + (m - 1), scaled(k, quadratic + '^' + m));
        const inside = poly([a, 0, b]);
        if (level === 2) return anti(kx(2 * k * a) + '*cos(' + inside + ')', scaled(k, 'sin(' + inside + ')'));
        return anti(kx(2 * k * a) + '*e^(' + inside + ')', scaled(k, 'e^(' + inside + ')'));
    }
    if (kind === 'parts') {
        if (level === 1) return anti(kx(k * a * a) + '*' + e, '(' + poly([k * a, -k]) + ')*' + e);
        if (level === 2)
            return anti(
                kx(k * a * a) + '*' + c,
                sum([
                    [k * a, 'x*' + s],
                    [k, c],
                ]),
            );
        return anti(
            kx(k * m * m, 'x^' + (m - 1)) + '*ln(x)',
            sum([
                [k * m, 'x^' + m + '*ln(x)'],
                [-k, 'x^' + m],
            ]),
        );
    }
    if (kind === 'rational') {
        const h = poly([a, -b]);
        if (level === 1) return anti(k * a + '/(' + h + ')', scaled(k, 'ln(abs(' + h + '))'));
        if (level === 2) return anti(k * b + '/(x^2+' + b * b + ')', scaled(k, 'atan(x/' + b + ')'));
        const den = poly([1, b - a, -a * b]);
        return anti(
            k * (a + b) + '/(' + den + ')',
            sum([
                [k, 'ln(abs(x-' + a + '))'],
                [-k, 'ln(abs(x+' + b + '))'],
            ]),
        );
    }
    if (kind === 'trig') {
        if (level === 1) return anti(scaled(k * a, s), scaled(-k, c));
        if (level === 2)
            return anti(
                scaled(4 * k * a, s + '^2'),
                sum([
                    [2 * k * a, 'x'],
                    [-k, 'sin(' + kx(2 * a) + ')'],
                ]),
            );
        return anti(scaled(2 * k * a, s + '*' + c), scaled(k, s + '^2'));
    }
    if (kind === 'bounds') {
        if (level === 1) return definite(poly([2 * k, a]), b, -a, k * (a * a - b * b) - a * (a + b));
        if (level === 2) return definite(kx(2 * k * m) + quadratic + '^' + (m - 1), 0, a, k * ((a * a + b) ** m - b ** m));
        return definite(scaled(k * a, s), 0, a === 1 ? 'pi' : 'pi/' + a, 2 * k);
    }
    if (level === 1) return definite(k + '/(x+' + b + ')^2', a, 'inf', qs(q(k).div(a + b)));
    if (level === 2) return definite(k + '/sqrt(x+' + b + ')', -b, a * a - b, 2 * k * a);
    return definite(kx(k) + '*' + expTerm(1, -a), 0, 'inf', qs(q(k).div(a * a)));
}

// In the translated coordinate u=x-h all boundaries are known by
// construction. In particular removing one preimage need not remove its height.
function studyTask(g, level, family) {
    const h = g.int(-8, 8),
        a = g.int(1, 6),
        b = g.int(1, 9),
        u = '(' + lin(h) + ')',
        r = a * a,
        l = h - a,
        t = h + a;
    const all = '(-inf;inf)',
        none = '∅',
        pt = (...xs) => '{' + xs.join(';') + '}',
        up = (x) => '(' + x + ';inf)',
        down = (x) => '(-inf;' + x + ')',
        join = (...parts) => parts.join(' U '),
        except = (x) => join(down(x), up(x)),
        between = (x, y) => '(' + x + ';' + y + ')',
        above = (x) => '[' + x + ';inf)';
    function task(expr, increasing, decreasing, range, extra = {}) {
        return {
            op: 'study',
            task: expr,
            prompt: msg('generate.tasks.study'),
            answer: { domain: all, increasing, decreasing, constant: none, maxima: none, minima: none, range, ...extra },
        };
    }
    if (family === 'inverse' || family === 'contact') {
        const d = '[' + (h - 1) + ';' + (h + 1) + ']',
            open = between(h - 1, h + 1),
            top = a + '*pi/2';
        if (family === 'inverse') {
            if (level === 1) return task(a + '*asin' + u, open, none, '[-' + top + ';' + top + ']', { domain: d });
            if (level === 2) return task(a + '*acos' + u, none, open, '[0;' + a + '*pi]', { domain: d });
            return task(a + '*atan' + u, all, none, between('-' + top, top));
        }
        if (level === 3)
            return task(a + '*atan(1/' + u + ')', none, except(h), join(between('-' + top, 0), between(0, top)), { domain: except(h), jumps: pt(h) });
        const q = level === 1 ? 'asin(' + u + '^2)' : 'acos(1-2*' + u + '^2)';
        return task(a + '*' + q, between(h, h + 1), between(h - 1, h), '[0;' + (level === 1 ? top : a + '*pi') + ']', { domain: d, minima: pt(h) });
    }
    if (family === 'log-line') {
        if (level === 1) return task(a + '*ln(abs' + u + ')', up(h), down(h), all, { domain: except(h), poles: pt(h) });
        if (level === 2) return task(u + '-' + a + '*ln' + u, up(t), between(h, t), above(a + '-' + a + '*ln(' + a + ')'), { domain: up(h), minima: pt(t) });
        const x = h * a + 1 + '/' + a;
        return task('ln' + u + '-' + a + '*' + u, between(h, x), up(x), '(-inf;-1-ln(' + a + ')]', { domain: up(h), maxima: pt(x) });
    }
    if (family === 'exp-line') {
        const x = h + '+ln(' + a + ')';
        if (level === 1) return task('exp(' + a + '*' + u + ')-' + a + '*' + u + '+' + b, up(h), down(h), above(1 + b), { minima: pt(h) });
        if (level === 2) return task(a + '*' + u + '-exp' + u, down(x), up(x), '(-inf;' + a + '*ln(' + a + ')-' + a + ']', { maxima: pt(x) });
        return task(a + '*exp(-' + u + ')+' + u, up(x), down(x), above('1+ln(' + a + ')'), { minima: pt(x) });
    }
    if (family === 'variable-power') {
        const x = h + (level === 2 ? '+1/e' : '+e');
        if (level === 1) return task(u + '^(' + a + '*ln' + u + ')', up(h + 1), between(h, h + 1), above(1), { domain: up(h), minima: pt(h + 1) });
        if (level === 2) return task(u + '^(' + a + '*' + u + ')', up(x), between(h, x), above('e^(-' + a + '/e)'), { domain: up(h), minima: pt(x) });
        return task(u + '^(' + a + '/' + u + ')', between(h, x), up(x), '(0;e^(' + a + '/e)]', { domain: up(h), maxima: pt(x) });
    }
    if (family === 'exp') {
        if (level === 1) return task(a + '*exp' + u + '+' + b, all, none, up(b));
        if (level === 2) return task(a + '*exp(-' + u + '^2)', down(h), up(h), '(0;' + a + ']', { maxima: pt(h) });
        const x = 'ln(' + a + ')';
        return task('(exp(x)-' + a + ')^2+' + b, up(x), down(x), above(b), { minima: pt(x) });
    }
    if (family === 'log') {
        if (level === 1) return task(a + '*ln' + u + '+' + b, up(h), none, all, { domain: up(h), poles: pt(h) });
        if (level === 2) return task(a + '*ln' + u + '^2+' + b, up(h + 1), between(h, h + 1), above(b), { domain: up(h), minima: pt(h + 1) });
        return task(b + '*ln(' + r + '-' + u + '^2)', between(l, h), between(h, t), '(-inf;' + b + '*ln(' + r + ')]', { domain: between(l, t), maxima: pt(h) });
    }
    if (family === 'growth') {
        if (level === 1) return task(a + '*' + u + '*exp(-' + u + ')', down(h + 1), up(h + 1), '(-inf;' + a + '/e]', { maxima: pt(h + 1) });
        if (level === 2)
            return task(a + '*' + u + '^2*exp(-' + u + ')', between(h, h + 2), join(down(h), up(h + 2)), above(0), { minima: pt(h), maxima: pt(h + 2) });
        const x = h + '+e';
        return task(a + '*ln' + u + '/' + u, between(h, x), up(x), '(-inf;' + a + '/e]', { domain: up(h), maxima: pt(x) });
    }
    if (family === 'period') {
        const end = (level === 3 ? 'pi' : '2*pi') + '/' + a;
        const half = 'pi/' + (level === 3 ? 2 * a : a);
        const domain = '[0;' + end + ')',
            range = '[' + (b - a) + ';' + (b + a) + ']';
        const build = (f, inc, dec, heights, extrema) => ({
            ...task(a + '*' + f + '(' + a + '*x)' + (level === 3 ? '^2' : '') + '+' + b, inc, dec, heights, { domain, ...extrema }),
            period: end,
        });
        if (level === 1) return build('cos', between(half, end), between(0, half), range, { maxima: pt(0), minima: pt(half) });
        if (level === 2) {
            const peak = 'pi/' + 2 * a,
                trough = '3*pi/' + 2 * a;
            return build('sin', join('[0;' + peak + ')', between(trough, end)), between(peak, trough), range, { maxima: pt(peak), minima: pt(trough) });
        }
        return build('sin', between(0, half), between(half, end), '[' + b + ';' + (a + b) + ']', { minima: pt(0), maxima: pt(half) });
    }
    const vertex = { minima: pt(h) };
    const wells = { minima: pt(l, t), maxima: pt(h) };
    if (family === 'turns') {
        if (level === 1) return task(a + '*' + u + '^2 + ' + b, up(h), down(h), above(b), vertex);
        if (level === 2) return task(u + '^3 - ' + 3 * r + '*' + u, join(down(l), up(t)), between(l, t), all, { maxima: pt(l), minima: pt(t) });
        return task('(' + u + '^2 - ' + r + ')^2', join(between(l, h), up(t)), join(down(l), between(h, t)), above(0), wells);
    }
    if (family === 'bend') {
        if (level === 1) return task(u + '^3 + ' + b, all, none, all, { inflections: pt(h) });
        if (level === 2) return task(a + '*' + u + '^4 + ' + b, up(h), down(h), above(b), { ...vertex, inflections: none });
        return task(u + '^3 + ' + a + '*' + u, all, none, all, { inflections: pt(h) });
    }
    if (family === 'poles') {
        if (level === 1) return task(a + '/' + u + ' + ' + b, none, except(h), except(b), { domain: except(h), poles: pt(h) });
        if (level === 2)
            return task(u + ' + ' + r + '/' + u, join(down(l), up(t)), join(between(l, h), between(h, t)), join('(-inf;' + -2 * a + ']', above(2 * a)), {
                domain: except(h),
                poles: pt(h),
                maxima: pt(l),
                minima: pt(t),
            });
        return task(r + '/(' + u + '^2 + ' + r + ')', down(h), up(h), '(0;1]', { maxima: pt(h) });
    }
    if (family === 'hole') {
        const cut = level === 3 ? t : h;
        const gap = { domain: except(cut), holes: pt(cut) };
        if (level === 1) return task('(' + poly(fromRoots([h, h - b])) + ')/' + u, except(h), none, except(b), gap);
        if (level === 2) return task(u + '^3/' + u + ' + ' + b, up(h), down(h), up(b), gap);
        return task('(' + poly(fromRoots([h, h, t])) + ')/(' + lin(t) + ')', join(between(h, t), up(t)), down(h), above(0), { ...gap, ...vertex });
    }
    if (family === 'abs') {
        if (level === 1) return task('abs' + u + ' + ' + b, up(h), down(h), above(b), vertex);
        if (level === 2) return task('abs(' + lin(l) + ') + abs(' + lin(t) + ')', up(t), down(l), above(2 * a), { constant: between(l, t) });
        return task(u + '^2 - ' + 2 * a + 'abs' + u, join(between(l, h), up(t)), join(down(l), between(h, t)), above(-r), wells);
    }
    if (level === 1) return task('sqrt' + u + ' + ' + b, up(h), none, above(b), { domain: above(h) });
    if (level === 2)
        return task('sqrt(' + r + ' - ' + u + '^2)', between(l, h), between(h, t), '[0;' + a + ']', { domain: '[' + l + ';' + t + ']', maxima: pt(h) });
    return task('sqrt(' + u + '^2 + ' + r + ') - ' + u, none, all, up(0));
}

const GEN = {
    'linear-eq'(g, level) {
        const r = level >= 3 ? q(g.nz(-9, 9)).div(q(g.pick([2, 3, 4, 5]))) : q(g.int(-9, 9));
        const a = g.nz(-6, 6);
        let c = g.nz(-6, 6);
        if (c === a) c = a + 1 || 2;
        const b = g.int(-12, 12);
        const d = q(a - c)
            .mul(r)
            .add(q(b)); // a·r + b = c·r + d
        const task = `${poly([a, b])} = ${poly([c, d])}`;
        return { op: 'solve', task, answer: { roots: [qs(r)] }, prompt: SOLVE };
    },
    'quadratic-eq'(g, level) {
        if (level >= 2 && g.r() < 0.12) {
            // no real roots: (x − p)² + s with s > 0
            const p = g.int(-5, 5);
            const s = g.int(1, 9);
            return { op: 'solve', task: `${poly([1, -2 * p, p * p + s])} = 0`, answer: { none: true }, prompt: SOLVE };
        }
        const [r1, r2] = level >= 3 ? [q(g.nz(-7, 7)).div(q(g.pick([2, 3]))), q(g.int(-6, 6))] : g.distinct(2, -9, 9).map(q);
        const k = level >= 2 ? g.pick([1, -1, 2, 3]) : 1;
        const c = fromRoots([r1, r2], k);
        const task = level >= 2 && g.r() < 0.4 ? `${poly([c[0], c[1], 0])} = ${qs(c[2].neg())}` : `${poly(c)} = 0`;
        const roots = [r1, r2].filter((x, i, a) => a.findIndex((y) => y.eq(x)) === i).map(qs);
        return { op: 'solve', task, answer: { roots }, prompt: SOLVE };
    },
    'exp-eq'(g, level) {
        const b = g.pick([2, 3, 5, 7]);
        const x0 = level >= 3 ? q(g.nz(-5, 5)).div(q(2)) : q(g.int(-4, 5));
        const a = g.nz(-3, 3);
        const c = g.int(-5, 5);
        const k = q(a).mul(x0).add(q(c)); // the exponent at x0
        if (!k.isInt() || k.abs().gt(q(6))) return GEN['exp-eq'](g, level);
        const rhs = k.isNeg() ? `1/${b ** Number(-k.n)}` : `${b ** Number(k.n)}`;
        const base = level >= 2 && g.r() < 0.5 ? `(1/${b})` : `${b}`;
        const exp = base.startsWith('(') ? poly([-a, -c]) : poly([a, c]);
        return { op: 'solve', task: `${base}^(${exp}) = ${rhs}`, answer: { roots: [qs(x0)] }, prompt: SOLVE };
    },
    'log-eq'(g, level) {
        const b = g.pick([2, 3, 5]);
        const k = g.int(level >= 2 ? -2 : 0, 4);
        const a = level >= 2 ? g.nz(-3, 3) : 1;
        const c = g.int(-9, 9);
        const x0 = q(b).pow(k).sub(q(c)).div(q(a)); // a·x0 + c = b^k
        return { op: 'solve', task: `log_${b}(${poly([a, c])}) = ${k}`, answer: { roots: [qs(x0)] }, prompt: SOLVE };
    },
    'radical-eq'(g, level) {
        if (level === 1) {
            const c = g.int(1, 8);
            const a = g.nz(-4, 4);
            const x0 = g.int(-8, 8);
            const b = c * c - a * x0;
            return { op: 'solve', task: `sqrt(${poly([a, b])}) = ${c}`, answer: { roots: [String(x0)] }, prompt: SOLVE };
        }
        // √(ax + b) = x + c: a valid root r1 (r1 + c ≥ 0) and an extraneous r2 (r2 + c < 0)
        const c = g.int(-4, 4);
        const r1 = g.int(-c, -c + 8);
        const r2 = g.int(-c - 8, -c - 1);
        const a = r1 + r2 + 2 * c;
        const b = c * c - r1 * r2;
        return { op: 'solve', task: `sqrt(${poly([a, b])}) = ${poly([1, c])}`, answer: { roots: [String(r1)] }, prompt: SOLVE };
    },
    'quad-ineq'(g, level) {
        const [r1, r2] = g.distinct(2, -8, 8).sort((u, v) => u - v);
        const k = level >= 2 ? g.pick([1, -1, 2, -3]) : 1;
        const op = g.pick(['<', '<=', '>', '>=']);
        const c = fromRoots([r1, r2], k);
        const closed = op.length === 2;
        const inside = (op[0] === '<') === k > 0;
        const ans = inside ? iv(r1, r2, closed, closed) : setText([iv(null, r1, false, closed), iv(r2, null, closed, false)]);
        return { op: 'ineq', task: `${poly(c)} ${op} 0`, answer: { set: ans }, prompt: msg('generate.tasks.solve_inequality') };
    },
    'rat-ineq'(g) {
        const [p, s] = g.distinct(2, -7, 7);
        const op = g.pick(['<', '<=', '>', '>=']);
        const [lo, hi] = p < s ? [p, s] : [s, p];
        const closedP = op.length === 2; // the zero of the numerator; the pole is always open
        const cl = (x) => closedP && x === p;
        const inside = op[0] === '<';
        const ans = inside ? iv(lo, hi, cl(lo), cl(hi)) : setText([iv(null, lo, false, cl(lo)), iv(hi, null, cl(hi), false)]);
        return { op: 'ineq', task: `(${lin(p)})/(${lin(s)}) ${op} 0`, answer: { set: ans }, prompt: msg('generate.tasks.solve_inequality') };
    },
    'log-value'(g) {
        const b = g.pick([2, 3, 5, 6, 7]);
        const kind = g.int(0, 3);
        if (kind === 0) {
            // log_b(b^m·c) − log_b(c) = m
            const m = g.int(1, 3);
            const c = g.pick([3, 5, 7, 11, 13].filter((x) => x !== b));
            return { op: 'value', task: `log_${b}(${b ** m * c}) - log_${b}(${c})`, answer: { value: String(m) }, prompt: msg('generate.tasks.find_value') };
        }
        if (kind === 1) {
            // (b^2)^(log_b c) = c²
            const c = g.int(2, 9);
            return { op: 'value', task: `${b * b}^(log_${b}(${c}))`, answer: { value: String(c * c) }, prompt: msg('generate.tasks.find_value') };
        }
        if (kind === 2) {
            // log_b(p) + log_b(r) with p·r = b^m
            const m = g.int(2, 4);
            const divs = [];
            for (let d = 2; d < b ** m; d++) if (b ** m % d === 0) divs.push(d);
            const p = g.pick(divs);
            return { op: 'value', task: `log_${b}(${p}) + log_${b}(${b ** m / p})`, answer: { value: String(m) }, prompt: msg('generate.tasks.find_value') };
        }
        // b^(log_b c + k) = c·b^k
        const c = g.int(2, 9);
        const k = g.int(1, 2);
        return { op: 'value', task: `${b}^(log_${b}(${c}) + ${k})`, answer: { value: String(c * b ** k) }, prompt: msg('generate.tasks.find_value') };
    },
    'power-value'(g) {
        const a = g.pick([2, 3, 5]);
        const kind = g.int(0, 2);
        if (kind === 0) {
            // a^(m/n)·a^(p/n) with an integer total; both exponents positive fractions in lowest terms (no 3/3, 14/7, 0/7)
            const n = g.pick([3, 4, 5, 7]);
            const total = g.int(1, 3);
            const coprime = [];
            for (let m = 1; m < total * n; m++) if (gcdInt(m, n) === 1) coprime.push(m);
            const m = g.pick(coprime);
            const p = total * n - m;
            return {
                op: 'value',
                task: `${a}^(${m}/${n}) * ${a}^(${p}/${n})`,
                answer: { value: String(a ** total) },
                prompt: msg('generate.tasks.find_value'),
            };
        }
        if (kind === 1) {
            // (a^k)^(m/k), m/k in lowest terms: 8^(2/3), 27^(4/3), 9^(3/2) — not 9^(2/2)
            const k = g.pick([2, 3]);
            const m = g.pick(k === 2 ? [1, 3] : [1, 2, 4]);
            return { op: 'value', task: `${a ** k}^(${m}/${k})`, answer: { value: String(a ** m) }, prompt: msg('generate.tasks.find_value') };
        }
        // a^(u)·(a^2)^(v)/a^(w)
        const u = g.int(1, 6);
        const v = g.int(1, 3);
        const w = g.int(1, u + 2 * v - 1);
        const e = u + 2 * v - w;
        return { op: 'value', task: `${a}^${u} * ${a * a}^${v} / ${a}^${w}`, answer: { value: String(a ** e) }, prompt: msg('generate.tasks.find_value') };
    },
    'trig-value'(g) {
        // k·sqrt(2)·sin/cos(±45° + 180°n) and friends with integer answers
        const rows = [
            { f: 'sin', deg: 30, v: q(1).div(q(2)), root: '' },
            { f: 'cos', deg: 60, v: q(1).div(q(2)), root: '' },
            { f: 'sin', deg: 45, v: q(1).div(q(2)), root: 'sqrt(2)' },
            { f: 'cos', deg: 45, v: q(1).div(q(2)), root: 'sqrt(2)' },
            { f: 'tg', deg: 45, v: q(1), root: '' },
            { f: 'sin', deg: 60, v: q(1).div(q(2)), root: 'sqrt(3)' },
        ];
        const row = g.pick(rows);
        // reduction: θ = ±deg + 180n (sign from the quadrant)
        const n = g.int(-1, 2);
        const minus = g.r() < 0.5;
        const theta = (minus ? -row.deg : row.deg) + 180 * n;
        const rad = (theta * Math.PI) / 180;
        const exactSign = Math.sign(row.f === 'sin' ? Math.sin(rad) : row.f === 'cos' ? Math.cos(rad) : Math.tan(rad));
        const k = g.pick([2, 4, 6, 8, 10, 12]);
        // k·root·f(θ) = k·(root·value) where root·(√2/2) → the rows keep value·root² = integer/2
        const value = row.root
            ? q(k)
                  .mul(row.v)
                  .mul(q(row.root === 'sqrt(2)' ? 2 : 3))
            : q(k).mul(row.v);
        const task = `${k}${row.root ? row.root : ''} ${row.f}(${theta}°)`;
        return { op: 'value', task, answer: { value: qs(value.mul(q(exactSign))) }, prompt: msg('generate.tasks.find_value') };
    },
    extremum(g, level) {
        // f' = 3(x − p)(x − s): f = x³ − (3/2)(p + s)x² + 3ps·x + c, p + s even
        const p = g.int(-4, 3);
        const s = p + 2 * g.int(1, 3);
        const c = g.int(-10, 10);
        const A = [1, (-3 * (p + s)) / 2, 3 * p * s, c];
        const f = (x) => x ** 3 + A[1] * x * x + A[2] * x + c;
        const kind = g.pick(['max', 'min']);
        // a segment around one critical point
        const around = kind === 'max' ? p : s; // p is the local max, s the local min
        const lo = around - g.int(1, 2);
        const hi = around + g.int(1, level >= 2 ? 3 : 1);
        const cands = [lo, hi, ...[p, s].filter((x) => x > lo && x < hi)].map(f);
        const value = kind === 'max' ? Math.max(...cands) : Math.min(...cands);
        return {
            op: 'extremum',
            task: poly(A),
            answer: { value: String(value) },
            kind,
            segment: [String(lo), String(hi)],
            prompt: kind === 'max' ? msg('generate.tasks.find_greatest_value_on', { lo, hi }) : msg('generate.tasks.find_least_value_on', { lo, hi }),
        };
    },
    'definite-integral'(g, level) {
        const deg = level >= 2 ? 3 : 2;
        const cs = Array.from({ length: deg + 1 }, () => g.int(-5, 5));
        if (cs[0] === 0) cs[0] = 1;
        const a = g.int(-2, 1);
        const b = a + g.int(1, 3);
        // ∫ Σ c_i x^(deg−i) = Σ c_i x^(deg−i+1)/(deg−i+1)
        const F = (x) =>
            cs.reduce(
                (acc, c, i) =>
                    acc.add(
                        q(c)
                            .mul(q(x).pow(deg - i + 1))
                            .div(q(deg - i + 1)),
                    ),
                Q.ZERO,
            );
        const value = F(b).sub(F(a));
        return {
            op: 'integral',
            task: poly(cs),
            bounds: [String(a), String(b)],
            answer: { value: qs(value) },
            prompt: msg('generate.tasks.compute_integral_from_to', { a, b }),
        };
    },
    'linear-system'(g) {
        const x0 = g.int(-6, 6);
        const y0 = g.int(-6, 6);
        let a1;
        let b1;
        let a2;
        let b2;
        do {
            [a1, b1, a2, b2] = [g.nz(-5, 5), g.nz(-5, 5), g.nz(-5, 5), g.nz(-5, 5)];
        } while (a1 * b2 - a2 * b1 === 0);
        const eq = (a, b) => `${poly([a, 0])}${b < 0 ? ` - ${Math.abs(b) === 1 ? '' : Math.abs(b)}y` : ` + ${b === 1 ? '' : b}y`} = ${a * x0 + b * y0}`;
        return {
            op: 'system',
            task: [eq(a1, b1), eq(a2, b2)].join('; '),
            answer: { solutions: [[String(x0), String(y0)]] },
            prompt: msg('generate.tasks.solve_system'),
        };
    },
    factor(g, level) {
        const rs = g.distinct(level >= 2 ? 3 : 2, -6, 6);
        const k = level >= 3 ? g.pick([2, 3, -1]) : 1;
        const c = fromRoots(rs, k);
        const expr = `${k === 1 ? '' : k === -1 ? '-' : `${k}*`}${rs.map((r) => `(${lin(r)})`).join('*')}`;
        return { op: 'factor', task: poly(c), answer: { expr }, prompt: msg('generate.tasks.factor') };
    },
    'reduce-fraction'(g) {
        const [r1, r2, r3] = g.distinct(3, -6, 6);
        const top = fromRoots([r1, r2]);
        const bottom = fromRoots([r1, r3]);
        return {
            op: 'simplify',
            task: `(${poly(top)})/(${poly(bottom)})`,
            answer: { expr: `(${lin(r2)})/(${lin(r3)})` },
            prompt: msg('generate.tasks.reduce_fraction'),
        };
    },
    ode(g, level) {
        if (level === 1) {
            const k = g.nz(-3, 3);
            const c = g.nz(-5, 5);
            return {
                op: 'ode',
                task: `y' = ${k === 1 ? '' : k === -1 ? '-' : k}y; y(0) = ${c}`,
                answer: { expr: expTerm(c, k) },
                prompt: msg('generate.tasks.solve_initial_value_problem'),
            };
        }
        const [r1, r2] = g.distinct(2, -3, 3);
        const A = g.nz(-3, 3);
        const B = g.nz(-3, 3);
        const s = r1 + r2;
        const p = r1 * r2;
        const lhs = `y''${s === 0 ? '' : s > 0 ? ` - ${s === 1 ? '' : s}y'` : ` + ${-s === 1 ? '' : -s}y'`}${p === 0 ? '' : p > 0 ? ` + ${p === 1 ? '' : p}y` : ` - ${-p === 1 ? '' : -p}y`}`;
        return {
            op: 'ode',
            task: `${lhs} = 0; y(0) = ${A + B}; y'(0) = ${A * r1 + B * r2}`,
            answer: {
                expr: sum([
                    [A, r1 === 0 ? '' : `e^(${kx(r1)})`],
                    [B, r2 === 0 ? '' : `e^(${kx(r2)})`],
                ]),
            },
            prompt: msg('generate.tasks.solve_initial_value_problem'),
        };
    },
    'geometric-series'(g) {
        const den = g.pick([2, 3, 4, 5]);
        const num = g.nz(-(den - 1), den - 1);
        const ratio = q(num).div(q(den));
        const c = g.nz(-4, 4);
        const s = g.int(0, 2);
        const value = q(c).mul(ratio.pow(s)).div(Q.ONE.sub(ratio));
        return {
            op: 'series',
            task: `sum(${c}*(${num}/${den})^k, k, ${s}, inf)`,
            answer: { value: qs(value) },
            prompt: msg('generate.tasks.find_sum_of_series'),
        };
    },
    'param-two-roots'(g) {
        if (g.r() < 0.5) {
            const c = g.int(1, 6);
            return {
                op: 'param',
                task: `x^2 - 2a x + ${c * c} = 0`,
                param: 'a',
                want: 'two-roots',
                answer: { set: setText([iv(null, -c, false, false), iv(c, null, false, false)]) },
                prompt: msg('generate.tasks.for_which_are_there_two_roots'),
            };
        }
        const b = 2 * g.nz(-4, 4);
        return {
            op: 'param',
            task: `x^2 ${b < 0 ? '-' : '+'} ${Math.abs(b)}x + a = 0`,
            param: 'a',
            want: 'two-roots',
            answer: { set: iv(null, (b * b) / 4, false, false) },
            prompt: msg('generate.tasks.for_which_are_there_two_roots'),
        };
    },
    limit(g) {
        const kind = g.int(0, 2);
        if (kind === 0) {
            const r = g.nz(-6, 6);
            return {
                op: 'limit',
                task: `(x^2 - ${r * r})/(${lin(r)})`,
                at: String(r),
                answer: { value: String(2 * r) },
                prompt: msg('generate.tasks.find_limit_as_x', { r }),
            };
        }
        if (kind === 1) {
            const [a, d] = [g.nz(-6, 6), g.nz(-6, 6)];
            return {
                op: 'limit',
                task: `(${poly([a, g.int(-5, 5), g.int(-5, 5)])})/(${poly([d, g.int(-5, 5), g.nz(-5, 5)])})`,
                at: 'inf',
                answer: { value: qs(q(a).div(q(d))) },
                prompt: msg('generate.tasks.find_limit_as_x_2'),
            };
        }
        const [k, m] = [g.nz(1, 7), g.nz(1, 7)];
        return { op: 'limit', task: `sin(${k}x)/(${m}x)`, at: '0', answer: { value: qs(q(k).div(q(m))) }, prompt: msg('generate.tasks.find_limit_as_x_0') };
    },
    'trig-eq-interval'(g) {
        // k(t − c₁)(t − c₂) = 0 with t = cos x or sin x and table values; the roots on [Aπ; Bπ]
        const f = g.pick(['cos', 'sin']);
        // [value, arccos or arcsin of it in units of π]
        const vals =
            f === 'cos'
                ? [
                      [1, 0],
                      [-1, 1],
                      [0, 0.5],
                      [0.5, 1 / 3],
                      [-0.5, 2 / 3],
                  ]
                : [
                      [1, 0.5],
                      [-1, -0.5],
                      [0, 0],
                      [0.5, 1 / 6],
                      [-0.5, -1 / 6],
                  ];
        const [i1, i2] = g.distinct(2, 0, vals.length - 1);
        const [c1, c2] = [vals[i1][0], vals[i2][0]];
        const k = c1 % 1 !== 0 || c2 % 1 !== 0 ? 2 : 1;
        // k(t − c1)(t − c2) = k t² − k(c1 + c2)t + k c1 c2
        const A = k;
        const B = -k * (c1 + c2);
        const C = k * c1 * c2;
        const t = `${f}(x)`;
        const term = (c, pw) => (c === 0 ? '' : `${c < 0 ? ' - ' : ' + '}${Math.abs(c) === 1 && pw ? '' : Math.abs(c)}${pw}`);
        const task = `${A === 1 ? '' : A}${t}^2${term(B, t)}${term(C, '')} = 0`;
        const [lo, hi] = g.pick([
            [-2, -0.5],
            [0, 1.5],
            [1, 2.5],
            [-1, 0.5],
            [1.5, 3],
            [-3, -1.5],
        ]);
        const roots = [];
        for (const [c, base] of [vals[i1], vals[i2]]) {
            const bases = f === 'cos' ? [base, -base] : [base, 1 - base];
            for (const b0 of bases)
                for (let n = -4; n <= 4; n++) {
                    const x = b0 + 2 * n;
                    if (x >= lo - 1e-12 && x <= hi + 1e-12 && !roots.some((y) => Math.abs(y - x) < 1e-12)) roots.push(x);
                }
            void c;
        }
        const piText = (x) => {
            const r = q(Math.round(x * 6)).div(q(6));
            const num = r.n === 1n ? '' : r.n === -1n ? '-' : String(r.n);
            return r.isZero() ? '0' : r.isInt() ? `${num}pi` : `${num}pi/${r.d}`;
        };
        return {
            op: 'solve',
            task,
            interval: [piText(lo), piText(hi)],
            answer: { roots: roots.sort((u, v) => u - v).map(piText) },
            prompt: msg('generate.tasks.solve_and_find_roots_on', { lo: piText(lo), hi: piText(hi) }),
        };
    },
    'log-ineq'(g) {
        const small = g.r() < 0.4;
        const b = g.pick([2, 3, 5]);
        const base = small ? `1/${b}` : `${b}`;
        const k = g.int(0, 3);
        const a = g.nz(-3, 3);
        const c = g.int(-6, 6);
        const op = g.pick(['<', '<=', '>', '>=']);
        // log_base(ax + c) op k ⇔ ax + c op' base^k, with ax + c > 0
        const bound = small ? q(1).div(q(b ** k)) : q(b ** k);
        const up = (op[0] === '>') !== small; // ax + c above the bound
        const closed = op.length === 2;
        const z = q(-c).div(q(a)); // the domain edge
        const w = bound.sub(q(c)).div(q(a)); // where ax + c = bound
        let ans;
        if (a > 0) ans = up ? iv(w, null, closed, false) : iv(z, w, false, closed);
        else ans = up ? iv(null, w, false, closed) : iv(w, z, closed, false);
        return { op: 'ineq', task: `log_(${base})(${poly([a, c])}) ${op} ${k}`, answer: { set: ans }, prompt: msg('generate.tasks.solve_inequality') };
    },
    'exp-ineq'(g) {
        const small = g.r() < 0.4;
        const b = g.pick([2, 3, 5]);
        const base = small ? `(1/${b})` : `${b}`;
        const k = g.int(-2, 3);
        const a = g.nz(-3, 3);
        const c = g.int(-5, 5);
        const op = g.pick(['<', '<=', '>', '>=']);
        const rhs = k < 0 ? (small ? `${b ** -k}` : `1/${b ** -k}`) : small ? (k === 0 ? '1' : `1/${b ** k}`) : `${b ** k}`;
        // base^(ax + c) op base^k ⇔ ax + c op' k (flipped for a small base), then divide by a
        const up = (op[0] === '>') !== small;
        const closed = op.length === 2;
        const w = q(k - c).div(q(a));
        const right = up === a > 0; // x above w
        const ans = right ? iv(w, null, closed, false) : iv(null, w, false, closed);
        return { op: 'ineq', task: `${base}^(${poly([a, c])}) ${op} ${rhs}`, answer: { set: ans }, prompt: msg('generate.tasks.solve_inequality') };
    },
    'rational-eq'(g) {
        // (x − r)(x − s)/(x − r) = 0 written expanded: the root r is extraneous
        const [r, s] = g.distinct(2, -7, 7);
        const c = fromRoots([r, s]);
        return { op: 'solve', task: `(${poly(c)})/(${lin(r)}) = 0`, answer: { roots: [String(s)] }, prompt: SOLVE };
    },
    'nonlinear-system'(g) {
        const [u, w] = g.distinct(2, -6, 6);
        const s = u + w;
        const p = u * w;
        return {
            op: 'system',
            task: `x + y = ${s}; x y = ${p}`,
            answer: {
                solutions: [
                    [String(u), String(w)],
                    [String(w), String(u)],
                ],
            },
            prompt: msg('generate.tasks.solve_system'),
        };
    },
    'abs-eq'(g) {
        if (g.r() < 0.5) {
            const a = g.nz(-4, 4);
            const b = g.int(-8, 8);
            const c = g.int(1, 9);
            const roots = [q(c - b).div(q(a)), q(-c - b).div(q(a))].sort((u, v) => u.cmp(v)).map(qs);
            return { op: 'solve', task: `|${poly([a, b])}| = ${c}`, answer: { roots }, prompt: SOLVE };
        }
        const [a, b] = g.distinct(2, -8, 8);
        return {
            op: 'solve',
            task: `|x ${a < 0 ? '+' : '-'} ${Math.abs(a)}| = |x ${b < 0 ? '+' : '-'} ${Math.abs(b)}|`,
            answer: { roots: [qs(q(a + b).div(q(2)))] },
            prompt: SOLVE,
        };
    },
    antiderivative(g, level) {
        // f = F′ for a random F from a few shapes; F comes with the task (the check differentiates the answer)
        const a = g.nz(-4, 4);
        const b = g.int(-5, 5);
        const n = g.int(2, 5);
        const L = poly([a, b]);
        const R = poly([a, Math.abs(b) + 1]);
        const ax = kx(a);
        const shapes = [
            [`${a * n}(${L})^${n - 1}`, `(${L})^${n}`],
            [`${a}cos(${L})`, `sin(${L})`],
            [`(1 + ${a}x)e^(${ax})`, `x e^(${ax})`],
            [`${a}/(${L})`, `ln(abs(${L}))`],
            [`sin(${ax}) + ${a}x cos(${ax})`, `x sin(${ax})`],
            [`${a}/(2sqrt(${R}))`, `sqrt(${R})`],
            [`x e^(x^2)`, `e^(x^2)/2`],
            [`1/(x^2 + ${n * n})`, `atan(x/${n})/${n}`],
            [`x^2 sin(x^3)`, `-cos(x^3)/3`],
            [`ln(x)`, `x ln(x) - x`],
        ];
        const [f, F] = g.pick(level >= 2 ? shapes : shapes.slice(0, 4));
        return { op: 'integrate', task: f, answer: { expr: F }, prompt: msg('generate.tasks.find_antiderivative') };
    },
    'linear-ineq'(g, level) {
        // a·x + b op c·x + d with the boundary r: (a − c)·r + b = d
        const r = level >= 3 ? q(g.nz(-9, 9)).div(q(g.pick([2, 3, 4]))) : q(g.int(-9, 9));
        const a = g.nz(-6, 6);
        let c = level >= 2 ? g.int(-6, 6) : 0;
        if (c === a) c = a > 0 ? a - 1 : a + 1;
        const b = g.int(-12, 12);
        const d = q(a - c)
            .mul(r)
            .add(q(b));
        const op = g.pick(['<', '<=', '>', '>=']);
        // the inequality holds where (a − c)(x − r) op 0
        const closed = op.length === 2;
        const rightSide = (op[0] === '>') === a - c > 0;
        const set = rightSide ? iv(r, null, closed, false) : iv(null, r, false, closed);
        return { op: 'ineq', task: `${poly([a, b])} ${op} ${poly([c, d])}`, answer: { set }, prompt: msg('generate.tasks.solve_inequality') };
    },
    derivative(g, level) {
        // f and f′ written from the construction (the sum, product, quotient and chain rules by hand)
        const prompt = msg('generate.tasks.find_derivative');
        if (level === 1) {
            const n = g.int(2, 5);
            const m = g.int(1, n - 1);
            const a = g.nz(-6, 6);
            const b = g.nz(-9, 9);
            const c = g.int(-9, 9);
            const pw = (k) => (k === 0 ? '' : k === 1 ? 'x' : `x^${k}`);
            return {
                op: 'diff',
                task: sum([
                    [a, pw(n)],
                    [b, pw(m)],
                    [c, ''],
                ]),
                answer: {
                    expr: sum([
                        [a * n, pw(n - 1)],
                        [b * m, pw(m - 1)],
                    ]),
                },
                prompt,
            };
        }
        const k = g.nz(-3, 3);
        const n = g.int(level >= 3 ? 2 : 1, 4);
        const xn = (p) => (p === 0 ? '' : p === 1 ? 'x' : `x^${p}`);
        if (level === 2) {
            const kind = g.int(0, 2);
            if (kind === 0) {
                // (xⁿ e^(kx))′ = n xⁿ⁻¹ e^(kx) + k xⁿ e^(kx)
                const E_ = `e^(${kx(k)})`;
                return {
                    op: 'diff',
                    task: `${xn(n)} ${E_}`,
                    answer: {
                        expr: sum([
                            [n, `${xn(n - 1)} ${E_}`.trim()],
                            [k, `${xn(n)} ${E_}`],
                        ]),
                    },
                    prompt,
                };
            }
            if (kind === 1) {
                // (xⁿ sin kx)′ = n xⁿ⁻¹ sin kx + k xⁿ cos kx (k > 0: a school argument)
                const p = Math.abs(k);
                const S = `sin(${kx(p)})`;
                const C = `cos(${kx(p)})`;
                return {
                    op: 'diff',
                    task: `${xn(n)} ${S}`,
                    answer: {
                        expr: sum([
                            [n, `${xn(n - 1)} ${S}`.trim()],
                            [p, `${xn(n)} ${C}`],
                        ]),
                    },
                    prompt,
                };
            }
            // ((ax + b)/(cx + d))′ = (ad − bc)/(cx + d)²
            const [a, c] = [g.nz(-5, 5), g.int(1, 4)];
            let b = g.int(-6, 6);
            const d = g.nz(-6, 6);
            if (a * d - b * c === 0) b += 1;
            return { op: 'diff', task: `(${poly([a, b])})/(${poly([c, d])})`, answer: { expr: `${a * d - b * c}/(${poly([c, d])})^2` }, prompt };
        }
        const kind = g.int(0, 3);
        if (kind === 0) {
            // ((ax + b)ⁿ)′ = n·a·(ax + b)ⁿ⁻¹
            const a = g.nz(-4, 4);
            const b = g.nz(-6, 6);
            const m = n + 1;
            return { op: 'diff', task: `(${poly([a, b])})^${m}`, answer: { expr: `${m * a}(${poly([a, b])})^${m - 1}` }, prompt };
        }
        if (kind === 1) {
            // (ln(ax² + b))′ = 2ax/(ax² + b), a, b > 0
            const a = g.int(1, 5);
            const b = g.int(1, 9);
            return { op: 'diff', task: `ln(${poly([a, 0, b])})`, answer: { expr: `${2 * a}x/(${poly([a, 0, b])})` }, prompt };
        }
        if (kind === 2) {
            // (√(ax + b))′ = a/(2√(ax + b)), a, b > 0
            const a = g.int(1, 6);
            const b = g.int(1, 9);
            const root = `sqrt(${poly([a, b])})`;
            return { op: 'diff', task: root, answer: { expr: a % 2 === 0 ? `${a / 2 === 1 ? 1 : a / 2}/${root}` : `${a}/(2${root})` }, prompt };
        }
        // (e^(kx²))′ = 2k·x·e^(kx²)
        return { op: 'diff', task: `e^(${kx(k, 'x^2')})`, answer: { expr: `${2 * k}x e^(${kx(k, 'x^2')})` }, prompt };
    },
    'quadratic-system'(g, level) {
        const [a, b] = g.distinct(2, 1, 8);
        const r = a * a + b * b;
        const make = (task, pairs) => ({
            op: 'system',
            task,
            answer: { solutions: pairs.map((pair) => pair.map(String)) },
            prompt: msg('generate.tasks.solve_system'),
        });
        if (level === 1) {
            // Adding/subtracting fixes both squares. The signs are independent.
            return make(`x^2 + y^2 = ${r}; x^2 - y^2 = ${a * a - b * b}`, [
                [a, b],
                [-a, b],
                [a, -b],
                [-a, -b],
            ]);
        }
        if (level === 2) {
            // The product links the signs. Interchanging coordinates keeps both equations.
            const c = g.pick([-b, b]);
            return make(`x^2 + y^2 = ${r}; x y = ${a * c}`, [
                [a, c],
                [c, a],
                [-a, -c],
                [-c, -a],
            ]);
        }
        // Equal circles with distinct centres (h ± a,k), meeting at (h,k ± b).
        const h = g.int(-5, 5);
        const k = g.int(-5, 5);
        const circle = (cx) => `(${lin(cx)})^2 + (${lin(k, 'y')})^2 = ${r}`;
        return make(`${circle(h - a)}; ${circle(h + a)}`, [
            [h, k - b],
            [h, k + b],
        ]);
    },
    'nested-system'(g, level) {
        const prompt = msg('generate.tasks.solve_system');
        if (level === 1) {
            let d;
            do d = g.int(2, 40);
            while (Number.isInteger(Math.sqrt(d)));
            const x = 'sqrt(' + d + ')';
            // y² = x forces the positive root. Both signs of y remain.
            return {
                op: 'system',
                prompt,
                task: 'x^2 = ' + d + '; y^2 = x',
                answer: {
                    solutions: [
                        [x, 'sqrt(' + x + ')'],
                        [x, '-sqrt(' + x + ')'],
                    ],
                },
            };
        }
        // Intersect y = x² with a circle centred at (0,h).
        // y² + (1-2h)y + h²-r = 0, discriminant 1+4(r-h).
        // At h=0 only one root is positive. For h>0 and h<r<h² both are.
        const h = level === 2 ? 0 : g.int(3, 8);
        let r;
        let d;
        do {
            r = g.int(h + 1, h ? h * h - 1 : 35);
            d = 1 + 4 * (r - h);
        } while (Number.isInteger(Math.sqrt(d)));
        const square = h ? '(y - ' + h + ')^2' : 'y^2';
        const task = 'x^2 + ' + square + ' = ' + r + '; y = x^2';
        const solutions = (h ? ['-', '+'] : ['+']).flatMap((sign) => {
            const y = '(' + (2 * h - 1) + sign + 'sqrt(' + d + '))/2';
            return [
                ['-sqrt(' + y + ')', y],
                ['sqrt(' + y + ')', y],
            ];
        });
        return { op: 'system', task, prompt, answer: { solutions } };
    },
    'radical-system'(g, level) {
        const a = g.int(1, 8);
        const b = g.int(1, 6);
        if (level === 1) {
            return pairTask(`x^2 = ${a * a}; y = abs(${lin(b)})`, [
                [a, Math.abs(a - b)],
                [-a, a + b],
            ]);
        }
        if (level === 2) {
            // The circle passes through (a,b). Substituting y² = x + b² - a
            // gives the other possible abscissa -a-1. Its radicand can be negative.
            const task = `x^2 + y^2 = ${a * a + b * b}; y = sqrt(${lin(a - b * b)})`;
            const d = b * b - 2 * a - 1;
            const pairs = [[a, b]];
            if (d >= 0) pairs.push([-a - 1, d ? 'sqrt(' + d + ')' : '0']);
            return pairTask(task, pairs);
        }
        // Squaring and subtracting gives (x-y)(x+y+s)=0. Nonnegative
        // coordinates and c >= 2 exclude x+y = -s for either sign s.
        const c = g.int(2, 28);
        const s = g.pick([-1, 1]);
        const side = (v) => 'sqrt(' + c + (s === 1 ? '+' : '-') + v + ')';
        const root = '(' + s + '+sqrt(' + (4 * c + 1) + '))/2';
        return pairTask('x = ' + side('y') + '; y = ' + side('x'), [[root, root]]);
    },
    'combined-root-system'(g, level) {
        const [a, b] = g.distinct(2, 1, 9);
        if (level === 1) {
            // At x=-a the radical vanishes, so a strict sign would lose a solution.
            const k = g.nz(-4, 4);
            const expr = sum([
                [b, ''],
                [k, `sqrt(x + ${a})`],
            ]);
            const y = sum([
                [b, ''],
                [k, `sqrt(${2 * a})`],
            ]);
            return pairTask(`x^2 = ${a * a}; y = ${expr}`, [
                [-a, b],
                [a, y],
            ]);
        }
        const first = `sqrt(x) + sqrt(y) = ${a + b}`;
        if (level === 2) {
            const k = g.int(1, 4);
            return pairTask(first + '; ' + kx(k, 'sqrt(x)') + ' - sqrt(y) = ' + (k * a - b), [[a * a, b * b]]);
        }
        // The sum and the sum of squares determine the unordered pair of roots.
        return pairTask(first + '; x + y = ' + (a * a + b * b), [
            [a * a, b * b],
            [b * b, a * a],
        ]);
    },
    'absolute-system'(g, level) {
        const [a, b] = g.distinct(2, 1, 9);
        if (level === 1) {
            const k = g.nz(-4, 4);
            const expr = sum([
                [a, ''],
                [k, `abs(${lin(b)})`],
            ]);
            return pairTask(`x^2 = ${a * a}; y = ${expr}`, [
                [-a, a + k * (a + b)],
                [a, a + k * Math.abs(a - b)],
            ]);
        }
        const first = `abs(x) + abs(y) = ${a + b}`;
        const signs = (x, y) => [
            [x, y],
            [-x, y],
            [x, -y],
            [-x, -y],
        ];
        if (level === 2) return pairTask(first + '; abs(x) - abs(y) = ' + (a - b), signs(a, b));
        // a and b are distinct and positive, so exchanging magnitudes doubles the count.
        return pairTask(first + '; x^2 + y^2 = ' + (a * a + b * b), [...signs(a, b), ...signs(b, a)]);
    },
    'shifted-power-eq'(g, level) {
        // The two values of t=(x-h)^2 determine both the coefficients
        // and all real preimages independently of the polynomial solver.
        const [a, b] = g.distinct(2, 1, 8);
        const h = level === 1 ? 0 : g.nz(-6, 6);
        const z = h ? '(' + lin(h) + ')' : 'x';
        const equation = (sumT, productT, roots) => ({
            op: 'solve',
            task:
                sum([
                    [1, z + '^4'],
                    [-sumT, z + '^2'],
                    [productT, ''],
                ]) + ' = 0',
            prompt: SOLVE,
            answer: { roots: roots.map(String) },
        });
        if (level === 1) return equation(a * a + b * b, a * a * b * b, [-a, a, -b, b]);
        if (level === 2) return equation(a * a - b, -a * a * b, [h - a, h + a]);
        // a+3 ± √d are distinct, positive and irrational.
        const d = g.pick([2, 3, 5, 6, 7, 10, 11, 13]);
        const c = a + 3;
        const roots = ['-', '+'].flatMap((sign) => ['-', '+'].map((inner) => h + ' ' + sign + ' sqrt(' + c + ' ' + inner + ' sqrt(' + d + '))'));
        return equation(2 * c, c * c - d, roots);
    },
    'function-substitution-eq'(g, level) {
        const base = g.pick([2, 3, 5]);
        const [a, b] = g.distinct(2, 0, level === 1 ? 10 : 4);
        const equation = (task, roots) => ({ op: 'solve', task: task + ' = 0', prompt: SOLVE, answer: { roots: roots.map(String) } });
        if (level === 1) {
            const u = a + 1,
                v = b + 1;
            return equation(
                sum([
                    [1, 'x'],
                    [-u - v, 'sqrt(x)'],
                    [u * v, ''],
                ]),
                [u * u, v * v],
            );
        }
        if (level === 2) {
            const u = base ** a,
                v = base ** b;
            return equation(
                sum([
                    [1, base * base + '^x'],
                    [-u - v, '*' + base + '^x'],
                    [u * v, ''],
                ]),
                [a, b],
            );
        }
        const t = 'log_' + base + '(x)';
        const u = -a - 1,
            v = b + 1;
        return equation(
            sum([
                [1, t + '^2'],
                [-u - v, t],
                [u * v, ''],
            ]),
            [qs(q(base).pow(u)), base ** v],
        );
    },
    'trig-series-eq'(g, level) {
        // Offsets and periods follow directly from the unit circle and
        // the factorizations below, independently of the trig solver.
        const equation = (task, families) => ({ op: 'solve', task, prompt: SOLVE, answer: { families } });
        const a = level === 3 ? g.int(2, 6) : g.int(1, 7);
        const arg = (n) => (n === 1 ? '' : n) + 'x';
        const sign = g.pick([1, -1]);
        const period = '2pi/' + a;
        const sine = [sign + 'pi/' + 6 * a, 5 * sign + 'pi/' + 6 * a].map((b) => [b, period]);
        if (level === 1) {
            if (g.pick([true, false])) return equation('sin(' + arg(a) + ') = ' + sign + '/2', sine);
            const b = (sign === 1 ? 'pi' : '2pi') + '/' + 3 * a;
            return equation('cos(' + arg(a) + ') = ' + sign + '/2', [
                [b, period],
                ['-' + b, period],
            ]);
        }
        // cos(ax) (2 sin(ax) - sign) = 0
        const cosineZeros = ['pi/' + 2 * a, 'pi/' + a];
        if (level === 2) return equation('sin(' + arg(2 * a) + ') = ' + (sign === 1 ? '' : '-') + 'cos(' + arg(a) + ')', [cosineZeros, ...sine]);
        // F(ax) (2 cos(x) + sign) = 0
        const f = g.pick(['sin', 'cos']);
        const term = (n) => f + '(' + arg(n) + ')';
        const task = term(a + 1) + (sign === 1 ? ' + ' : ' - ') + term(a) + ' + ' + term(a - 1) + ' = 0';
        const b = sign === 1 ? '2pi/3' : 'pi/3';
        return equation(task, [f === 'sin' ? ['0', 'pi/' + a] : cosineZeros, [b, '2pi'], ['-' + b, '2pi']]);
    },
    'trig-ineq'(g, level) {
        // Build an arc on the unit circle in twelfths of pi, then project
        // it to x. No equation solver or interval library is involved.
        const a = g.int(1, 4),
            u = kx(a);
        const closed = g.pick([true, false]),
            above = g.pick([true, false]);
        const op = (above ? '>' : '<') + (closed ? '=' : '');
        const pi = (t) => {
            const r = q(t).div(12 * a);
            if (r.isZero()) return '0';
            return (r.n === 1n ? '' : r.n === -1n ? '-' : String(r.n)) + 'pi' + (r.d === 1n ? '' : '/' + r.d);
        };
        let task,
            left,
            right,
            lc = closed,
            hc = closed;
        const period = level === 1 ? 24 : 12;
        if (level === 1) {
            const sine = g.pick([true, false]),
                positive = g.pick([true, false]);
            const radius = positive ? 4 : 8,
                center = sine ? 6 : 0;
            task = '2' + (sine ? 'sin' : 'cos') + '(' + u + ') ' + op + ' ' + (positive ? '1' : '-1');
            left = center - radius;
            right = center + radius;
            if (!above) [left, right] = [right, left + period];
        } else if (level === 2) {
            const tangent = g.pick([true, false]),
                positive = g.pick([true, false]);
            task = (tangent ? 'tan' : 'cot') + '(' + u + ') ' + op + ' ' + (positive ? '1' : '-1');
            const start = tangent ? -6 : 0,
                root = positive ? 3 : tangent ? -3 : 9;
            if (tangent === above) {
                left = root;
                right = start + period;
                hc = false;
            } else {
                left = start;
                right = root;
                lc = false;
            }
        } else {
            const sine = g.pick([true, false]),
                c = g.pick([1, 2, 3]);
            task = '4' + (sine ? 'sin' : 'cos') + '(' + u + ')^2 ' + op + ' ' + c;
            // arcsin(sqrt(c)/2) equals (c+1)pi/12 for c = 1, 2, 3.
            const center = sine ? 0 : 6,
                radius = c + 1;
            left = center - radius;
            right = center + radius;
            if (above) [left, right] = [right, left + period];
        }
        // The general solution is stored on [0,T). Level 3 asks for
        // a closed segment, so its right endpoint may also be included.
        const bounded = level === 3;
        const lo = bounded ? g.pick([-12 * a, 0]) : 0;
        const hi = bounded ? lo + 24 * a : period;
        const pieces = [];
        for (let t = period * Math.ceil((lo - right) / period); t + left <= hi; t += period) {
            const l = Math.max(lo, t + left),
                h = Math.min(hi, t + right);
            const lClosed = l > t + left || lc;
            const hClosed = (h < t + right || hc) && (h < hi || bounded);
            if (l < h) pieces.push((lClosed ? '[' : '(') + pi(l) + '; ' + pi(h) + (hClosed ? ']' : ')'));
            else if (l === h && lClosed && hClosed) pieces.push('{' + pi(l) + '}');
        }
        const set = setText(pieces);
        if (bounded)
            return {
                op: 'ineq',
                task,
                interval: [pi(lo), pi(hi)],
                answer: { set },
                prompt: msg('generate.tasks.solve_on_interval', { lo: pi(lo), hi: pi(hi) }),
            };
        return { op: 'ineq', task, answer: { base: set, period: pi(period) }, prompt: msg('generate.tasks.solve_inequality') };
    },
    'inverse-trig-eq': (g, level) => inverseTask(g, level, false),
    'inverse-trig-ineq': (g, level) => inverseTask(g, level, true),
    'fraction-trig-ineq'(g, level) {
        // Construct the key directly from the order of the crossings on
        // the unit circle. A denominator crossing always has an open end.
        const closed = g.pick([true, false]);
        const band = (lo, hi, lc = false, hc = false) => (lc ? '[' : '(') + lo + '; ' + hi + (hc ? ']' : ')');
        const problem = (num, den, positive) => '(' + num + ') / (' + den + ') ' + (positive ? '>' : '<') + (closed ? '= ' : ' ') + '0';
        const periodic = (task, parts, period) => ({
            op: 'ineq',
            task,
            answer: { base: setText(parts), period },
            prompt: msg('generate.tasks.solve_inequality'),
        });
        if (level === 1) {
            const d = g.pick([5, 7, 11, 13]),
                n = g.int(1, d - 2),
                m = g.int(n + 1, d - 1);
            const f = g.pick(['sin', 'cos']);
            const term = (k) => d + f + '(x) - ' + k;
            const angle = (k) => 'a' + f + '(' + k + '/' + d + ')';
            const a = angle(n),
                b = angle(m);
            const task = problem(term(n), term(m), false);
            const parts =
                f === 'sin'
                    ? [band(a, b, closed), band('pi-' + b, 'pi-' + a, false, closed)]
                    : [band(b, a, false, closed), band('2pi-' + a, '2pi-' + b, closed)];
            return periodic(task, parts, '2pi');
        }
        const a = g.int(3, 11),
            b = g.int(3, 11),
            positive = g.pick([true, false]);
        if (level === 2) {
            const f = g.pick(['tan', 'cot']),
                t = f + '(x)';
            const alpha = 'a' + f + '(' + a + ')',
                beta = 'pi-a' + f + '(' + b + ')';
            const task = problem(t + ' - ' + a, t + ' + ' + b, positive);
            const parts =
                f === 'tan'
                    ? positive
                        ? [band(alpha, 'pi/2', closed), band('pi/2', beta)]
                        : [band('0', alpha, true, closed), band(beta, 'pi')]
                    : positive
                      ? [band('0', alpha, false, closed), band(beta, 'pi')]
                      : [band(alpha, beta, closed)];
            return periodic(task, parts, 'pi');
        }
        // 0 < alpha < beta < pi-alpha < 2pi-beta < 2pi for a,b >= 3.
        const alpha = 'asin(1/' + a + ')',
            beta = 'acos(1/' + b + ')';
        const task = problem(a + 'sin(x) - 1', b + 'cos(x) - 1', positive);
        const parts = positive
            ? [band(alpha, beta, closed), band('pi-' + alpha, '2pi-' + beta, closed)]
            : [band('0', alpha, true, closed), band(beta, 'pi-' + alpha, false, closed), band('2pi-' + beta, '2pi', false, true)];
        return {
            op: 'ineq',
            task,
            interval: ['0', '2pi'],
            answer: { set: setText(parts) },
            prompt: msg('generate.tasks.solve_on_interval', { lo: '0', hi: '2pi' }),
        };
    },
    'phase-trig-eq': (g, level) => phaseTask(g, level, false),
    'phase-trig-ineq': (g, level) => phaseTask(g, level, true),
    'abs-trig-eq': (g, level) => absoluteTrigTask(g, level, false),
    'abs-trig-ineq': (g, level) => absoluteTrigTask(g, level, true),
    'power-system': (g, level) => powerSystem(g, level, false),
    'shifted-power-system': (g, level) => powerSystem(g, level, true),
    'param-leading': (g, level) => parameterTask(g, level, true),
    'param-threshold': (g, level) => parameterTask(g, level, false),
    'param-cubic': (g, level) => graphTask(g, level, 'cubic'),
    'param-quartic': (g, level) => graphTask(g, level, 'quartic'),
    'param-pole': (g, level) => graphTask(g, level, 'pole'),
    'param-sqrt-line': (g, level) => radicalParameter(g, level, 'line'),
    'param-sqrt-arc': (g, level) => radicalParameter(g, level, 'arc'),
    'param-sqrt-gap': (g, level) => radicalParameter(g, level, 'gap'),
    'param-sqrt-inside': (g, level) => radicalParameter(g, level, 'inside'),
    'param-sqrt-factor': (g, level) => radicalParameter(g, level, 'factor'),
    'param-sqrt-quartic': (g, level) => radicalParameter(g, level, 'quartic'),
    'param-pair-sum': (g, level) => radicalParameter(g, level, 'pair-sum'),
    'param-pair-difference': (g, level) => radicalParameter(g, level, 'pair-difference'),
    'param-pair-ray': (g, level) => radicalParameter(g, level, 'pair-ray'),
    'root-ineq-sign': (g, level) => rootInequality(g, level, 'sign'),
    'root-ineq-pair': (g, level) => rootInequality(g, level, 'pair'),
    'root-ineq-product': (g, level) => rootInequality(g, level, 'product'),
    'root-ineq-fraction': (g, level) => rootInequality(g, level, 'fraction'),
    'root-ineq-nested': (g, level) => rootInequality(g, level, 'nested'),
    'base-log': (g, level) => baseTask(g, level, 'log'),
    'base-compare': (g, level) => baseTask(g, level, 'compare'),
    'base-inverse': (g, level) => baseTask(g, level, 'inverse'),
    'base-power': (g, level) => baseTask(g, level, 'power'),
    'base-exponent': (g, level) => baseTask(g, level, 'exponent'),
    'base-equation': (g, level) => baseTask(g, level, 'equation'),
    'base-surd': (g, level) => baseTask(g, level, 'surd'),
    'coord-exp-system': (g, level) => coordinateSystem(g, level, 'exp'),
    'coord-scale-system': (g, level) => coordinateSystem(g, level, 'scale'),
    'coord-log-system': (g, level) => coordinateSystem(g, level, 'log'),
    'coord-log-square-system': (g, level) => coordinateSystem(g, level, 'log-square'),
    'coord-mixed-system': (g, level) => coordinateSystem(g, level, 'mixed'),
    'vieta-cube-system': (g, level) => vietaSystem(g, level, 'cube'),
    'vieta-odd-system': (g, level) => vietaSystem(g, level, 'odd'),
    'vieta-sign-system': (g, level) => vietaSystem(g, level, 'sign'),
    'vieta-domain-system': (g, level) => vietaSystem(g, level, 'domain'),
    'vieta-cases-system': (g, level) => vietaSystem(g, level, 'cases'),
    'vieta-independent-system': (g, level) => vietaSystem(g, level, 'independent'),
    'quad-work-eq': (g, level) => quadraticPractice(g, level, 'work'),
    'quad-surd-eq': (g, level) => quadraticPractice(g, level, 'surd'),
    'quad-work-ineq': (g, level) => quadraticPractice(g, level, 'work-ineq'),
    'quad-reciprocal-eq': (g, level) => quadraticPractice(g, level, 'reciprocal'),
    'quad-reciprocal-ineq': (g, level) => quadraticPractice(g, level, 'reciprocal-ineq'),
    'quad-inverse-ineq': (g, level) => quadraticPractice(g, level, 'inverse'),
    'triple-vieta-system': (g, level) => tripleTask(g, level, 'vieta'),
    'triple-newton-system': (g, level) => tripleTask(g, level, 'newton'),
    'triple-powers-system': (g, level) => tripleTask(g, level, 'powers'),
    'triple-products-system': (g, level) => tripleTask(g, level, 'products'),
    'triple-spheres-system': (g, level) => tripleTask(g, level, 'spheres'),
    'triple-plane-system': (g, level) => tripleTask(g, level, 'plane'),
    'triple-domain-system': (g, level) => tripleTask(g, level, 'domain'),
    'triple-high-system': (g, level) => symmetricTask(g, level, 'high'),
    'triple-identities-system': (g, level) => symmetricTask(g, level, 'identities'),
    'triple-coupled-system': (g, level) => symmetricTask(g, level, 'coupled'),
    'triple-mixed-system': (g, level) => symmetricTask(g, level, 'mixed'),
    'triple-signs-system': (g, level) => symmetricTask(g, level, 'signs'),
    'triple-even-system': (g, level) => symmetricTask(g, level, 'even'),
    'cubic-cardano-eq': (g, level) => cubicPractice(g, level, 'cardano'),
    'cubic-angle-eq': (g, level) => cubicPractice(g, level, 'angle'),
    'cubic-ineq': (g, level) => cubicPractice(g, level, 'signs'),
    'cubic-system': (g, level) => cubicPractice(g, level, 'line'),
    'triple-cubic-system': (g, level) => cubicPractice(g, level, 'triple'),
    'diff-product': (g, level) => derivativeTask(g, level, 'product'),
    'diff-quotient': (g, level) => derivativeTask(g, level, 'quotient'),
    'diff-chain': (g, level) => derivativeTask(g, level, 'chain'),
    'diff-higher': (g, level) => derivativeTask(g, level, 'higher'),
    'diff-partial': (g, level) => derivativeTask(g, level, 'partial'),
    'diff-slope': (g, level) => derivativeTask(g, level, 'slope'),
    'diff-tangent': (g, level) => derivativeTask(g, level, 'tangent'),
    'int-sub': (g, level) => integralTask(g, level, 'sub'),
    'int-parts': (g, level) => integralTask(g, level, 'parts'),
    'int-rational': (g, level) => integralTask(g, level, 'rational'),
    'int-trig': (g, level) => integralTask(g, level, 'trig'),
    'int-bounds': (g, level) => integralTask(g, level, 'bounds'),
    'int-improper': (g, level) => integralTask(g, level, 'improper'),
    'lim-cancel': (g, level) => limitTask(g, level, 'cancel'),
    'lim-root': (g, level) => limitTask(g, level, 'root'),
    'lim-infinity': (g, level) => limitTask(g, level, 'infinity'),
    'lim-equiv': (g, level) => limitTask(g, level, 'equiv'),
    'lim-power': (g, level) => limitTask(g, level, 'power'),
    'lim-hopital': (g, level) => limitTask(g, level, 'hopital'),
    'lim-sides': (g, level) => limitTask(g, level, 'sides'),
    'lim-squeeze': (g, level) => limitTask(g, level, 'squeeze'),
    'lim-growth': (g, level) => limitTask(g, level, 'growth'),
    'lim-series': (g, level) => limitTask(g, level, 'series'),
    'study-turns': (g, level) => studyTask(g, level, 'turns'),
    'study-bend': (g, level) => studyTask(g, level, 'bend'),
    'study-poles': (g, level) => studyTask(g, level, 'poles'),
    'study-hole': (g, level) => studyTask(g, level, 'hole'),
    'study-abs': (g, level) => studyTask(g, level, 'abs'),
    'study-root': (g, level) => studyTask(g, level, 'root'),
    'study-exp': (g, level) => studyTask(g, level, 'exp'),
    'study-log': (g, level) => studyTask(g, level, 'log'),
    'study-growth': (g, level) => studyTask(g, level, 'growth'),
    'study-period': (g, level) => studyTask(g, level, 'period'),
    'study-inverse': (g, level) => studyTask(g, level, 'inverse'),
    'study-contact': (g, level) => studyTask(g, level, 'contact'),
    'study-log-line': (g, level) => studyTask(g, level, 'log-line'),
    'study-exp-line': (g, level) => studyTask(g, level, 'exp-line'),
    'study-variable-power': (g, level) => studyTask(g, level, 'variable-power'),
};

export const TASK_KINDS = Object.freeze(Object.keys(GEN));

/** One task of a kind, reproducible by its seed; level 1–3. */
export function generateTask(kind, opts = {}) {
    const gen = GEN[kind];
    if (!gen) throw new Error(`unknown task kind ${kind}; known: ${TASK_KINDS.join(', ')}`);
    const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    const level = Math.min(3, Math.max(1, opts.level ?? 1));
    const t = gen(rng(seed * 97 + level), level);
    return { family: kind, level, seed, ...t };
}

/** A reproducible batch: count tasks from consecutive seeds, duplicates skipped. */
export function generateSet(kind, opts = {}) {
    const count = opts.count ?? 10;
    const out = [];
    const seen = new Set();
    for (let s = opts.seed ?? 1; out.length < count && s < (opts.seed ?? 1) + count * 20; s++) {
        const t = generateTask(kind, { ...opts, seed: s });
        const key = t.task + JSON.stringify(t.bounds ?? t.segment ?? t.at ?? '');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(t);
    }
    return out;
}
