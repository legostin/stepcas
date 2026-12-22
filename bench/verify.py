"""stepcas bench: recompute every expected answer with SymPy, independently of the engine.

    node bench/prep-verify.mjs && bench/.venv/bin/python bench/verify.py [--id ID] [--op system] [--prefix gen-fraction-trig-]

Prints MISMATCH lines (a wrong expected answer in the corpus) and a summary. Tasks SymPy can't settle are
'unverified' (they keep the hand-computed answer).
"""
import json
import re
import signal
import sys
from itertools import product
from pathlib import Path

import sympy as sp
from sympy import (E, Eq, I, Integer, Interval, Matrix, Rational, S, Symbol, FiniteSet, Union, EmptySet, oo, pi,
                   N, diff, integrate, limit, simplify, solveset, symbols, sqrt, log, exp, sin, cos, tan, cot, sec, csc,
                   asin, acos, atan, acot, sinh, cosh, tanh, coth, asinh, acosh, atanh, Abs, sign, floor, ceiling,
                   factorial, root, cbrt, Ne, And)
from sympy.solvers.inequalities import solve_univariate_inequality
from sympy.solvers.solvers import unrad

HERE = Path(__file__).parent
x, y, z, t, n, k, a, b, c = symbols('x y z t n k a b c', real=True)
NS = {name: obj for name, obj in vars(sp).items() if not name.startswith('_')}
NS.update(dict(x=x, y=y, z=z, t=t, n=n, k=k, a=a, b=b, c=c, E=E, e=E, I=I, oo=oo, pi=pi))
TOL = 1e-7


class Timeout(Exception):
    pass


def _alarm(signum, frame):
    raise Timeout()


signal.signal(signal.SIGALRM, _alarm)


def ev(src):
    return eval(src, dict(NS))


def fnum(e):
    v = complex(N(e, 30))
    return v.real if abs(v.imag) < 1e-12 else float('nan')


def close(p, q):
    if p == q:
        return True
    return abs(p - q) <= TOL * max(1, abs(p), abs(q))


def same_numbers(got, want):
    g = sorted(set(round(v, 9) for v in got))
    w = sorted(set(round(v, 9) for v in want))
    return len(g) == len(w) and all(close(p, q) for p, q in zip(g, w))


def parse_set(text):
    """RU interval notation: (-inf; 1] U (3; +inf), {3}, [0; 2]."""
    parts = [p.strip() for p in re.split(r'\s*[U∪]\s*', text)]
    out = EmptySet
    for p in parts:
        if p.startswith('{'):
            out = Union(out, FiniteSet(*[ev(prep(v)) for v in p[1:-1].split(';')]))
            continue
        lo, hi = [s.strip() for s in p[1:-1].split(';')]
        lo = -oo if 'inf' in lo else ev(prep(lo))
        hi = oo if 'inf' in hi else ev(prep(hi))
        out = Union(out, Interval(lo, hi, left_open=p[0] == '(', right_open=p[-1] == ')'))
    return out


def prep(s):
    s = s.replace('^', '**')
    # Preserve exact fractions inside inverse functions in text answer keys.
    s = re.sub(r'((?:asin|acos|atan|acot)\()(-?\d+)/(\d+)\)', r'\1Rational(\2,\3))', s)
    s = re.sub(r'(\d)(pi|sqrt)', r'\1*\2', s)
    return s


def same_set(s1, s2):
    pts = [i / 7 - 40 for i in range(0, 560)]
    for bnd in list(getattr(s1, 'boundary', [])) + list(getattr(s2, 'boundary', [])):
        try:
            v = fnum(bnd)
            pts += [v, v - 1e-6, v + 1e-6]
        except Exception:
            pass
    for p in pts:
        if (sp.Float(p) in s1) != (sp.Float(p) in s2):
            return False, p
    return True, None


def real_roots(eq, var, dom=S.Reals):
    sol = solveset(eq, var, domain=dom)
    return sol


def sample_set(sol, lo=-20, hi=20):
    """Numbers of a solveset answer inside [lo, hi] (ImageSets are unrolled)."""
    vals = []
    if isinstance(sol, FiniteSet):
        return [fnum(s) for s in sol]
    if isinstance(sol, Union):
        for arg in sol.args:
            r = sample_set(arg, lo, hi)
            if r is None:
                return None
            vals += r
        return vals
    if isinstance(sol, sp.ImageSet):
        lam = sol.lamda
        nvar = lam.variables[0]
        for m in range(-40, 41):
            try:
                v = fnum(lam.expr.subs(nvar, m))
            except Exception:
                continue
            if lo - 1e-9 <= v <= hi + 1e-9:
                vals.append(v)
        return vals
    if isinstance(sol, sp.Intersection) or isinstance(sol, sp.Complement):
        return None
    if sol == EmptySet:
        return []
    return None


def fam_values(fams, lo=-20, hi=20):
    out = []
    for bsrc, psrc in fams:
        b0, p0 = fnum(ev(bsrc)), fnum(ev(psrc))
        mm = int((lo - b0) // p0) - 1
        while b0 + mm * p0 <= hi + 1e-9:
            v = b0 + mm * p0
            if v >= lo - 1e-9:
                out.append(v)
            mm += 1
    return out


def satisfies(eq, var, r):
    """The root really solves the equation: both sides defined and real there, and equal."""
    try:
        lv = complex(N(eq.lhs.subs(var, r), 30))
        rv = complex(N(eq.rhs.subs(var, r), 30))
    except Exception:
        return False
    if abs(lv.imag) > 1e-9 or abs(rv.imag) > 1e-9:
        return False
    return abs(lv.real - rv.real) <= 1e-8 * max(1, abs(lv.real), abs(rv.real))


def roots_verdict(eq, var, got, want_vals, want_nodes):
    """SymPy's roots must all be expected ones; expected roots SymPy missed must pass substitution."""
    gs = sorted(set(round(q, 9) for q in got))
    ws = sorted(set(round(q, 9) for q in want_vals))
    # SymPy sometimes keeps roots where both sides are equal complex numbers (√(−2) = √(−2)): real roots only
    extra = [g for g in gs if not any(close(g, w) for w in ws) and satisfies(eq, var, sp.Float(g, 30))]
    if extra:
        return 'MISMATCH', f'SymPy has more roots: {extra[:6]}'
    missing = [w for w in ws if not any(close(g, w) for g in gs)]
    if not missing:
        return 'ok', None
    bad = [w for w, node in zip(want_vals, want_nodes) if round(w, 9) in [round(m, 9) for m in missing] and not satisfies(eq, var, node)]
    if bad:
        return 'MISMATCH', f'not roots: {bad[:6]}'
    return 'ok', 'SymPy incomplete, expected roots checked by substitution'


import mpmath


def num_fn(expr, var):
    f = sp.lambdify(var, expr, modules=['mpmath'])

    def g(q):
        try:
            v = complex(f(mpmath.mpf(q)))
        except Exception:
            return float('nan')
        if abs(v.imag) >= 1e-12 or v.real in (float('inf'), float('-inf')):
            return float('nan')
        return v.real
    return g


def scan_roots(expr, var, lo, hi, steps=24000):
    """Real roots of expr on [lo, hi] by a fine scan: sign changes (not poles) and near-zero dips, refined."""
    f = num_fn(expr, var)
    xs = [lo + (hi - lo) * i / steps for i in range(steps + 1)]
    ys = [f(q) for q in xs]
    out = []
    for i in range(steps):
        a0, b0, fa, fb = xs[i], xs[i + 1], ys[i], ys[i + 1]
        if fa != fa or fb != fb:
            continue
        if fa == 0:
            out.append(a0)
            continue
        if fa * fb < 0 and abs(fa) < 1e3 and abs(fb) < 1e3:
            for _ in range(80):
                m = (a0 + b0) / 2
                fm = f(m)
                if fm != fm:
                    break
                if fa * fm <= 0:
                    b0, fb = m, fm
                else:
                    a0, fa = m, fm
            if abs(f((a0 + b0) / 2)) < 1e-6:
                out.append((a0 + b0) / 2)
    for i in range(1, steps):
        if ys[i] == ys[i] and ys[i - 1] == ys[i - 1] and ys[i + 1] == ys[i + 1]:
            if abs(ys[i]) <= abs(ys[i - 1]) and abs(ys[i]) <= abs(ys[i + 1]) and abs(ys[i]) < 1e-3:
                try:
                    r = float(mpmath.findroot(lambda q: f(q), xs[i]))
                    if lo - 1e-9 <= r <= hi + 1e-9 and abs(f(r)) < 1e-9:
                        out.append(r)
                except Exception:
                    pass
    res = []
    for r in sorted(out):
        if not res or abs(r - res[-1]) > 1e-6:
            res.append(r)
    return res


def real_scan(eq, var, lo, hi):
    """Roots where both sides are real numbers: lg(x² − 15) = lg(2x) has no root at −3, even though lg(−6) = lg(−6)
    in the complex numbers (SymPy's view)."""
    fl, fr = num_fn(eq.lhs, var), num_fn(eq.rhs, var)
    return [r for r in scan_roots(eq.lhs - eq.rhs, var, lo, hi) if fl(r) == fl(r) and fr(r) == fr(r)]


def numeric_solve_check(eq, var, t, ans):
    lo, hi = (-60.0, 60.0)
    if t.get('interval'):
        lo, hi = fnum(ev(t['interval'][0])), fnum(ev(t['interval'][1]))
    got = real_scan(eq, var, lo, hi)
    if 'families' in ans:
        want = fam_values(ans['families'], lo, hi)
    elif ans.get('none'):
        want = []
    elif t.get('ask') and t['ask'] != 'roots':
        g = sorted(got)
        val = {'min': g[0], 'max': g[-1], 'sum': sum(g), 'count': len(g)}.get(t['ask']) if g else None
        return ('ok', 'numeric') if val is not None and close(val, fnum(ev(ans['value']))) else ('MISMATCH', f'numeric roots {g[:8]}')
    else:
        want = [q for q in (fnum(ev(r)) for r in ans['roots']) if lo - 1e-9 <= q <= hi + 1e-9]
    return ('ok', 'numeric') if same_numbers(got, want) else ('MISMATCH', f'numeric roots {got[:8]}')


def phase_check(t, rel, var, ans):
    """Certify crossings directly in the original wave, without finding its phase."""
    expr = rel.lhs - rel.rhs
    terms = expr.atoms(sin, cos)
    args = {term.args[0] for term in terms}
    if len(args) != 1:
        return 'unverified', 'expected a common argument'
    u, = args
    k = u.coeff(var)
    a, b = expr.coeff(sin(u)), expr.coeff(cos(u))
    c = expr - a*sin(u) - b*cos(u)
    if u != k*var or k.is_positive is not True or not all(v.is_Rational for v in (a, b, c, k)):
        return 'unverified', 'expected one sinusoid with rational coefficients'
    # A line at distance |c|/sqrt(a²+b²) < 1 from the origin cuts
    # the unit circle twice. Both crossings are simple.
    if a*a + b*b <= c*c:
        return 'unverified', 'expected two simple crossings'
    period = 2*pi/k
    bounded = 'interval' in t
    window = Interval(0, period) if bounded else Interval.Ropen(0, period)
    if bounded and list(map(ev, t['interval'])) != [0, period]:
        return 'unverified', 'expected one full turn'
    if 'families' in ans:
        pts = []
        for base, step in ans['families']:
            base, step = ev(base), ev(step)
            count = simplify(period/step)
            if count not in (1, 2):
                return 'MISMATCH', 'incompatible period'
            pts.extend(base + i*step for i in range(int(count)))
        want = FiniteSet(*pts)
    elif 'roots' in ans:
        want = FiniteSet(*map(ev, ans['roots']))
    else:
        if not bounded and ev(ans['period']) != period:
            return 'MISMATCH', 'wrong period'
        want = parse_set(ans.get('base', ans.get('set')))
    if want - window != EmptySet:
        return 'MISMATCH', 'answer outside one turn'
    cuts = sorted(set(want.boundary) | {S.Zero, period}, key=lambda p: N(p, 40))
    if any(simplify(q-p).is_positive is not True for p, q in zip(cuts, cuts[1:])):
        return 'unverified', 'angle order'
    values = [simplify(sp.expand_trig(expr.subs(var, p))) for p in cuts]
    if any(v.is_zero is None for v in values):
        return 'unverified', 'unresolved crossing'
    if sum(v.is_zero for v in values[:-1]) != 2:
        return 'MISMATCH', 'expected two distinct crossings in one turn'
    for i, (p, value) in enumerate(zip(cuts, values)):
        if p == period and not bounded:
            break
        expected = rel.func(value, 0)
        if expected not in (S.false, S.true):
            return 'unverified', 'endpoint sign'
        if want.contains(p) != expected:
            return 'MISMATCH', f'wrong bracket at {p}'
        if p == period:
            break
        # The sign just to the right of a simple zero is the sign of
        # its derivative. No further zero is possible inside this cell.
        right = simplify(sp.expand_trig(diff(expr, var).subs(var, p))) if value.is_zero else value
        expected = rel.func(right, 0)
        if expected not in (S.false, S.true):
            return 'unverified', 'derivative sign'
        if want.contains((p+cuts[i+1])/2) != expected:
            return 'MISMATCH', f'wrong interval after {p}'
    return 'ok', None


def abs_trig_check(t, rel, var, ans):
    """Check a nonnegative comparison on each monotone quadrant of sin²(kx)."""
    # Abs(tan u) and Abs(cot u) are nonnegative on their domains. SymPy
    # cannot infer the global sign because the argument has real poles.
    if not all(side.func == Abs or side.is_nonnegative for side in (rel.lhs, rel.rhs)):
        return 'unverified', 'squaring needs two nonnegative sides'
    args = {f.args[0] for f in rel.atoms(sin, cos, tan, cot)}
    if len(args) != 1:
        return 'unverified', 'expected one angle'
    u, = args
    k = u.coeff(var)
    if k.is_Integer is not True or k <= 0 or u != k*var:
        return 'unverified', 'expected a positive multiple of x'
    # Squaring preserves the comparison here. The original poles stay excluded.
    z = Symbol('z', real=True)
    def square(side):
        return (side.args[0] if side.func == Abs else side)**2
    expr = (square(rel.lhs) - square(rel.rhs)).xreplace({
        sin(u)**2: z, cos(u)**2: 1-z, tan(u)**2: z/(1-z), cot(u)**2: (1-z)/z})
    if expr.free_symbols != {z}:
        return 'unverified', 'could not reduce to sine squared'
    num, den = sp.fraction(sp.cancel(expr))
    roots = solveset(num, z, Interval.open(0, 1))
    if roots.is_finite_set is not True or len(roots) != 1 or solveset(den, z, Interval.open(0, 1)) != EmptySet:
        return 'unverified', 'expected one crossing in each quadrant'
    crossing, = roots
    period = pi/k
    bounded = 'interval' in t
    if bounded and list(map(ev, t['interval'])) != [0, 2*pi]:
        return 'unverified', 'expected a closed turn'
    window = Interval(0, 2*pi) if bounded else Interval.Ropen(0, period)
    if 'families' in ans:
        if any(ev(p) != period for _, p in ans['families']):
            return 'MISMATCH', 'incorrect family period'
        want = FiniteSet(*(ev(b) for b, _ in ans['families']))
    elif 'roots' in ans:
        want = FiniteSet(*map(ev, ans['roots']))
    else:
        if not bounded and ev(ans['period']) != period:
            return 'MISMATCH', 'incorrect interval period'
        want = parse_set(ans.get('base', ans.get('set')))
    if want - window != EmptySet:
        return 'MISMATCH', 'answer outside the window'
    axes = [period*i/2 for i in range(4*k + 1 if bounded else 3)]
    points = sorted(set(want.boundary) - set(axes), key=lambda q: N(q, 40))
    if len(points) + 1 != len(axes):
        return 'MISMATCH', 'wrong number of crossings'
    for i, p in enumerate(points):
        a, b = axes[i:i+2]
        if simplify(p-a).is_positive is not True or simplify(b-p).is_positive is not True:
            return 'MISMATCH', 'crossing outside the quadrant'
        if simplify(sin(k*p)**2 - crossing) != 0:
            return 'MISMATCH', f'wrong crossing at {p}'
        start, end = i % 2, 1 - i % 2
        # The open cells have constant signs. Evaluate at interior z values.
        for q, value in [(a, start), ((a+p)/2, (start+crossing)/2), (p, crossing), ((p+b)/2, (end+crossing)/2), (b, end)]:
            pole = (value == 1 and rel.has(tan)) or (value == 0 and rel.has(cot))
            expected = S.false if pole or q not in window else rel.func(expr.subs(z, value), 0)
            if want.contains(q) != expected:
                return 'MISMATCH', f'wrong endpoint or cell at {q}'
    return 'ok', None


def trig_inequality_check(t, rel, var, ans):
    """Recompute sign cells with SymPy, checking the bracket at each boundary exactly."""
    from sympy.calculus.util import continuous_domain
    expr = rel.lhs - rel.rhs
    if 'period' in ans:
        period = ev(ans['period'])
        if sp.trigsimp(expr.subs(var, var + period) - expr) != 0:
            return 'MISMATCH', 'the proposed period does not repeat the expression'
        window = Interval.Ropen(0, period)
        want = parse_set(ans['base'])
    else:
        window = Interval(*map(ev, t['interval']))
        want = parse_set(ans['set'])
    if want - window != EmptySet:
        return 'MISMATCH', 'outside the requested interval'
    # Determine poles from the original quotient before solving its numerator.
    # Otherwise solveset can change a sine zero into a half-angle expression.
    domain = continuous_domain(expr, var, window)
    numerator, _ = sp.fraction(expr)
    roots = solveset(numerator, var, domain=window)
    # For positive arguments both principal angles lie in (0, pi/2).
    # SymPy may use atan(1/u) in the domain and acot(u) in the key.
    if expr.has(cot):
        def principal(s):
            return s.replace(lambda f: f.func == acot and f.args[0].is_positive is True,
                             lambda f: atan(1/f.args[0]))
        want, domain, roots = map(principal, (want, domain, roots))
    if roots.is_finite_set is not True:
        return 'unverified', str(roots)[:120]
    # SymPy can return acos(-u) where the key gives pi - acos(u).
    # The principal-branch reflection puts both cuts in the same form.
    def reflect(q):
        return q.replace(lambda f: f.func == acos and f.args[0].is_negative is True,
                         lambda f: pi - acos(-f.args[0]))
    cuts = {reflect(q) for q in roots} | set(domain.boundary) | set(window.boundary) | set(want.boundary)
    # Use a numerical ordering proposal only. Confirm the comparisons
    # and any duplicate boundary symbolically before testing open cells.
    ordered = sorted(cuts, key=lambda q: N(q, 40))
    cuts = []
    for q in ordered:
        if cuts:
            delta = simplify(q - cuts[-1])
            if delta.is_zero:
                continue
            if delta.is_positive is not True:
                return 'unverified', 'angle order'
        cuts.append(q)
    for q in cuts + [(a + b) / 2 for a, b in zip(cuts, cuts[1:])]:
        actual = simplify(rel.subs(var, q)) if q in domain else S.false
        if actual not in (S.true, S.false):
            return 'unverified', str(actual)
        if actual != want.contains(q):
            return 'MISMATCH', f'differs at {q}'
    return 'ok', None


def base_order_check(task, var, ans):
    """Recompute the generated families by monotonicity and a real substitution."""
    # Keep log(u,u) unevaluated until both domain restrictions are known.
    blog = sp.Function('BaseLog', real=True)
    expr = eval(task['task'], dict(NS, log=blog))
    cmp = expr.func
    left, right = expr.lhs, expr.rhs
    logs = expr.atoms(blog)
    powers = [p for p in expr.atoms(sp.Pow) if p.exp.has(var)]

    def solve(rel, z=var):
        if rel == S.true:
            return S.Reals
        if rel == S.false:
            return EmptySet
        if isinstance(rel, sp.Equality):
            return solveset(rel, z, S.Reals)
        return sp.solvers.inequalities.reduce_rational_inequalities([[rel]], z, relational=False)

    domain = S.Reals
    for arg, base in (f.args for f in logs):
        domain &= solve(arg > 0) & solve(base > 0) & solve(Ne(base, 1))
    for p in powers:
        domain &= solve(p.base > 0)

    def by_order(base, first, second):
        return ((solve(base > 1) & solve(cmp(first, second))) |
                (solve(base < 1) & solve(cmp(second, first))) |
                (solve(Eq(base, 1)) & solve(cmp(1, 1))))

    if left.func == blog and (right.func == blog or not right.has(var)):
        arg, base = left.args
        if right.func != blog or right.args[1] == base:
            threshold = base**right if right.func != blog else right.args[0]
            actual = by_order(base, arg, threshold)
        else:
            other, b = right.args
            if other != arg or not (arg > 1) or cmp != sp.StrictGreaterThan:
                return 'unverified', 'different argument or comparison'
            # For fixed argument > 1, log_b(arg) is decreasing separately
            # on (0,1) and (1,infinity). Across one, compare the signs.
            both = (solve(base > 1) & solve(b > 1)) | (solve(base < 1) & solve(b < 1))
            actual = (both & solve(base < b)) | (solve(base > 1) & solve(b < 1))
    elif not logs and left in powers:
        if right == 1 or (right in powers and right.base == left.base):
            actual = by_order(left.base, left.exp, 0 if right == 1 else right.exp)
        elif right in powers and right.exp == left.exp:
            actual = by_order(left.exp+1, left.base, right.base)
        else:
            return 'unverified', 'unrecognized powers'
    else:
        # Invert u = b**t with u = x-h. This is increasing, so every
        # interval and point can be mapped back with the same endpoints.
        args = {f.args if f.args[0].has(var) else f.args[::-1] for f in logs}
        if len(args) != 1:
            return 'unverified', 'no common substitution'
        u, base = args.pop()
        h = simplify(var-u)
        if h.has(var) or base.has(var) or not (base > 1):
            return 'unverified', 'no affine shift or increasing base'
        z = sp.Dummy('z', real=True)
        replace = {f: z if f.args[0] == u else 1/z for f in logs}
        def transformed(side):
            value = side.xreplace(replace).subs(var, h + base**z)
            if not powers:
                return value
            value = sp.factor(value)
            if value.is_positive is not True:
                raise ValueError('positive side required')
            return simplify(sp.expand_log(log(value), force=True)/log(base))
        values = solve(cmp(transformed(left), transformed(right)), z)
        def back(a):
            if isinstance(a, Union):
                return Union(*(back(part) for part in a.args))
            if isinstance(a, Interval):
                return Interval(h+base**a.start, h+base**a.end, a.left_open, a.right_open)
            if a == EmptySet or isinstance(a, FiniteSet):
                return FiniteSet(*(h+base**v for v in a))
            raise ValueError('non-explicit solution set')
        actual = back(values)
    actual &= domain
    expected = parse_set(ans['set']) if 'set' in ans else FiniteSet(*(ev(r) for r in ans['roots']))
    if actual.symmetric_difference(expected) != EmptySet:
        return 'MISMATCH', f'computed {actual}'
    return 'ok', None


def radical_inequality_check(rel, var, key):
    """Certify every boundary and open cell using the original real expressions."""
    delta = rel.lhs - rel.rhs
    if delta.has(sp.Float):
        return 'unverified', 'inexact coefficients'
    # A truth value can change only at an equality, a pole or a radicand
    # zero. Elimination may add cuts, which we test in the original task.
    guards = {}
    for expr in (rel.lhs, rel.rhs):
        for power in expr.atoms(sp.Pow):
            if power.exp.is_negative:
                guards[power.base, 'ne'] = None
            if power.exp.is_Rational and power.exp.q == 2:
                guards[power.base, 'ge'] = None
    cuts = set()
    for term in [delta, *(g for g, _ in guards)]:
        if not term.has(var):
            continue
        expr = sp.together(term).as_numer_denom()[0]
        equation = unrad(expr, var)
        if equation is not None:
            expr, auxiliary = equation
            if auxiliary:
                return 'unverified', 'auxiliary variable during elimination'
        poly = sp.Poly(expr, var, domain=sp.QQ)
        if poly.is_zero:
            return 'unverified', 'elimination produced an identity'
        cuts.update(poly.real_roots())
    bounds = [-oo, *sorted(cuts), oo]
    cells = [(at, FiniteSet(at)) for at in cuts]
    for lo, hi in zip(bounds, bounds[1:]):
        if lo == -oo:
            at = S.Zero if hi == oo else hi - 1
        else:
            at = lo + 1 if hi == oo else (lo + hi) / 2
        cells.append((at, Interval.open(lo, hi)))
    actual = EmptySet
    for at, cell in cells:
        valid = []
        for g, kind in guards:
            value = g.subs(var, at)
            valid.append(value.is_nonnegative if kind == 'ge' else value.is_nonzero)
        if False in valid:
            continue
        if None in valid:
            return 'unverified', f'undecided domain at {at}'
        sign = {'>': 'is_positive', '<': 'is_negative', '>=': 'is_nonnegative', '<=': 'is_nonpositive'}[rel.rel_op]
        residual = simplify(delta.subs(var, at))
        holds = getattr(residual, sign)
        if holds is None:
            holds = getattr(sp.sqrtdenest(residual), sign)
        if holds is None:
            return 'unverified', f'undecided sign at {at}'
        if holds:
            actual = Union(actual, cell)
    expected = parse_set(key)
    if actual.symmetric_difference(expected) != EmptySet:
        return 'MISMATCH', f'computed {actual}'
    return 'ok', None


def numeric_ineq_check(rel, var, want_set):
    f_l, f_r = num_fn(rel.lhs, var), num_fn(rel.rhs, var)
    op = type(rel).__name__
    test = {'StrictLessThan': lambda p, q: p < q, 'LessThan': lambda p, q: p <= q + 1e-12,
            'StrictGreaterThan': lambda p, q: p > q, 'GreaterThan': lambda p, q: p >= q - 1e-12}[op]
    pts = [i / 13 - 30 for i in range(0, 780)]
    for bnd in list(getattr(want_set, 'boundary', [])):
        try:
            v0 = fnum(bnd)
            pts += [v0 - 1e-5, v0 + 1e-5]
        except Exception:
            pass
    for p in pts:
        lv, rv = f_l(p), f_r(p)
        truth = (lv == lv and rv == rv) and test(lv, rv)
        if truth != (sp.Float(p) in want_set):
            return 'MISMATCH', f'differs at {p}'
    return 'ok', 'numeric'


def guarded_root_count(equation, guards, value):
    """Check every distinct candidate against the original domain and all sign conditions."""
    if equation.is_zero:
        return None
    if equation.degree() == 0:
        return 0
    roots = sp.roots(equation.as_expr(), x)
    if sum(roots.values()) != equation.degree():
        return None
    count = 0
    for candidate in roots:
        if candidate.is_real is False:
            continue
        if candidate.is_real is None:
            return None
        signs = [sp.expand(g.subs({x: candidate, a: value})).is_nonnegative for g in guards]
        if False in signs:
            continue
        if None in signs:
            return None
        if all(signs):
            count += 1
    return count


def exact_parameter_check(eq, kind, expected, radical=False, pair=False):
    """Certify whole cells, including poles, tangent levels and degree drops."""
    guards = []
    if pair:
        # Write the two signed terms as ±sqrt(U), ±sqrt(V). Squaring
        # preserves the equation exactly under these four polynomial tests.
        terms = [term.as_coeff_Mul() for term in eq.lhs.as_ordered_terms()]
        if len(terms) != 2 or not all(r.is_Pow and r.exp == S.Half for _, r in terms):
            return 'unverified', 'expected two weighted radicals'
        (k, p), (m, q) = terms
        u, v, z = k**2 * p.base, m**2 * q.base, eq.rhs
        cross = z**2 - u - v
        sign = k * z if k * m > 0 else k * z * (u - v)
        guards = [u, v, sign, k * m * cross]
        f, denominator = sp.expand(cross**2 - 4*u*v), S.One
    elif radical:
        # The generated left side is a positive multiple of one square root.
        # A root can enter or leave the allowed half-line only where guard=0.
        scale, root_term = eq.lhs.as_coeff_Mul()
        if scale.is_positive is not True or not root_term.is_Pow or root_term.exp != S.Half:
            return 'unverified', 'expected one square root on the left'
        guards = [eq.rhs]
        f, denominator = sp.expand(eq.lhs**2 - eq.rhs**2), S.One
    else:
        f, denominator = sp.together(eq.lhs - eq.rhs).as_numer_denom()
    if denominator.has(a):
        return 'unverified', 'parameter-dependent denominator'
    collision = sp.resultant(f, denominator, x)
    if collision == 0:
        return 'unverified', 'shared factor with denominator'
    # Between successive zeros the degree stays constant and simple real
    # roots cannot coalesce or cross a pole. Include every degree drop.
    resultant = sp.resultant(f, diff(f, x), x)
    if resultant == 0:
        return 'unverified', 'identically repeated factor'
    critical = set()
    cuts = [sp.Poly(f, x).LC(), resultant, collision]
    for guard in guards:
        # A permanent root on the boundary makes the full resultant zero.
        # Crossings with it are already covered by the discriminant.
        common = sp.gcd(f, guard, x)
        cuts.append(sp.resultant(f, sp.cancel(guard / common), x))
    for expr in cuts:
        if expr.has(a):
            critical.update(sp.Poly(expr, a, domain=sp.QQ).real_roots())
    bounds = [-oo, *sorted(critical), oo]
    cells = [(v, FiniteSet(v)) for v in critical]
    for left, right in zip(bounds, bounds[1:]):
        if left == -oo:
            value = 0 if right == oo else right - 1
        else:
            value = left + 1 if right == oo else (left + right) / 2
        cells.append((value, Interval.open(left, right)))

    actual = EmptySet
    for value, cell in cells:
        poly = sp.Poly(f.subs(a, value), x, extension=True)
        if guards:
            count = guarded_root_count(poly, guards, value)
            if count is None:
                return 'unverified', f'unresolved candidate at {value}'
        elif poly.is_zero:
            count = oo
        else:
            # Sturm counts on the square-free numerator, excluding all poles.
            reduced = poly.sqf_part()
            poles = sp.gcd(reduced, sp.Poly(denominator, x, domain=sp.QQ))
            count = reduced.exquo(poles).count_roots(-oo, oo)
        wanted = {'no-roots': 0, 'one-root': 1, 'two-roots': 2, 'infinite-roots': oo}.get(kind, kind)
        if (count >= 1 if kind == 'has-roots' else count == wanted):
            actual = Union(actual, cell)
    # Read rational endpoints exactly, without Python floating-point division.
    key = parse_set(re.sub(r'(-?\d+)/(\d+)', r'Rational(\1,\2)', expected))
    if actual.symmetric_difference(key) != EmptySet:
        return 'MISMATCH', f'expected parameter set {actual}'
    return 'ok', None


def param_check(t, ans):
    """For a grid of parameter values count the equation's real roots and compare with the expected set."""
    e = ev(t['task'])
    eq = e if isinstance(e, sp.Equality) else Eq(e, 0)
    kind = t.get('want', 'two-roots')
    if t['id'].startswith('gen-param-'):
        return exact_parameter_check(eq, kind, ans['set'], t['id'].startswith('gen-param-sqrt-'),
                                     t['id'].startswith('gen-param-pair-'))
    want = parse_set(ans['set'])
    grid = [sp.Rational(i, 4) for i in range(-48, 49)]
    for bnd in list(getattr(want, 'boundary', [])):
        grid += [sp.nsimplify(bnd)]
    for av in grid:
        e2 = (eq.lhs - eq.rhs).subs(a, av)
        try:
            sol = solveset(e2, x, S.Reals)
        except Exception:
            sol = None
        if isinstance(sol, FiniteSet) and all(s.is_real for s in sol):
            cnt = len(sol)
        elif sol == EmptySet:
            cnt = 0
        else:
            # transcendental: count real roots numerically (both sides real)
            cnt = len(real_scan(Eq(eq.lhs.subs(a, av), eq.rhs.subs(a, av)), x, -60.0, 60.0))
        ok_here = (cnt == kind) if isinstance(kind, int) else {'two-roots': cnt == 2, 'one-root': cnt == 1, 'has-roots': cnt >= 1, 'no-roots': cnt == 0}[kind]
        if ok_here != (av in want):
            return 'MISMATCH', f'a = {av}: {cnt} roots'
    return 'ok', 'grid'


def ode_check(raw, f):
    """y(x) = f solves the equation and meets the initial conditions (checked by substitution)."""
    from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor
    tr = standard_transformations + (implicit_multiplication_application, convert_xor)
    X = Symbol('x', real=True)
    Y = sp.Function('y')
    loc = {'x': X, 'y': Y, 'e': E, 'E': E, 'pi': pi}
    f = f.subs(x, X)

    def parse(text):
        s = text.replace("y''", 'D2').replace("y'", 'D1')
        s = re.sub(r'(?<![A-Za-z_])y(?![A-Za-z_(])', 'Y0', s)
        e = parse_expr(s, local_dict={**loc, 'D2': Symbol('D2'), 'D1': Symbol('D1'), 'Y0': Symbol('Y0')}, transformations=tr)
        return e.subs({Symbol('D2'): diff(f, X, 2), Symbol('D1'): diff(f, X), Symbol('Y0'): f})
    parts = [p.strip() for p in raw.split(';')]
    lhs, rhs = parts[0].split('=')
    res = simplify(parse(lhs) - parse(rhs))
    if res != 0:
        vals = [abs(fnum(res.subs(X, q))) for q in (0.3, 0.7, 1.9)]
        if max(vals) > 1e-9:
            return 'MISMATCH', f'residual {res}'
    for ic in parts[1:]:
        m = re.match(r"y('*)\((.+?)\)\s*=\s*(.+)$", ic)
        order = len(m.group(1))
        at = parse_expr(m.group(2), local_dict=loc, transformations=tr)
        val = parse_expr(m.group(3), local_dict=loc, transformations=tr)
        got = diff(f, X, order).subs(X, at) if order else f.subs(X, at)
        if not close(fnum(got), fnum(val)):
            return 'MISMATCH', f'{ic}: got {got}'
    return 'ok', None


def exact_coordinate_system(eqs, vs, ans):
    """Recover each bijection from the first row. Reduce over QQ, enumerate
    all roots in SymPy, then check the original equations and the answer key."""
    images = {}
    bases = {}
    coords = []
    for v in vs:
        term, = [t for t in sp.Add.make_args(eqs[0].lhs) if t.has(v)]
        if term.is_Pow and term.exp == v and term.base > 1:
            z = sp.Dummy(positive=True)
            bases[v] = term.base
            images[v] = log(z, term.base)
        else:
            atom, = [a for a in term.atoms(log) if a.has(v)]
            arg = atom.args[0]
            assert diff(arg, v) == 1
            base = simplify(exp(atom / term))
            assert base > 1
            z = sp.Dummy(real=True)
            images[v] = base**z - arg.subs(v, 0)
        coords.append(z)

    rows = []
    for eq in eqs:
        row = eq.lhs - eq.rhs
        if eq.lhs == sum(vs):
            base, = set(bases.values())
            row = exp(log(base) * row)
            row = sp.expand_power_exp(row.subs(images).expand()) - 1
        else:
            row = row.subs(images)
        row = row.replace(lambda f: f.is_Pow and f.base.is_Integer and bool(f.free_symbols),
                          lambda f: exp(sp.expand_log(log(f.base)) * f.exp))
        row = simplify(sp.expand_log(row.expand()))
        rows.append(sp.Poly(row, *coords, domain=sp.QQ).as_expr())
    actual = set()
    for point in sp.solve_poly_system(rows, *coords, strict=True) or []:
        if any(p.is_real is False or (z.is_positive and p.is_positive is False)
               for z, p in zip(coords, point)):
            continue
        assert all(p.is_real and (not z.is_positive or p.is_positive) for z, p in zip(coords, point))
        result = tuple(simplify(images[v].subs(dict(zip(coords, point)))) for v in vs)
        assert all(simplify((eq.lhs - eq.rhs).subs(dict(zip(vs, result)))) == 0 for eq in eqs)
        actual.add(result)
    expected = {tuple(ev(c) for c in point) for point in ans['solutions']}
    return ('ok', None) if actual == expected and len(expected) == len(ans['solutions']) else ('MISMATCH', str(actual))


def exact_power_system(eqs, vs, ans):
    """Project the original system without introducing powers as variables."""
    x, y = vs
    # Keep the input poles independently of projection and never cancel
    # a denominator that can remove one permutation of the same roots.
    parts = [(eq.lhs - eq.rhs).as_numer_denom() for eq in eqs]
    first, second = [num for num, den in parts]

    def rational_roots(poly):
        if poly.is_zero:
            raise ValueError('the projection is not finite')
        # The generated keys are rational. Use a Sturm count to ensure that
        # looking at rational roots cannot miss another real coordinate.
        roots = poly.ground_roots()
        if poly.sqf_part().count_roots(-oo, oo) != len(roots):
            raise ValueError('non-rational real projection')
        return roots

    projection = sp.Poly(sp.resultant(first, second, y), x, domain=sp.QQ)
    actual = set()
    for a in rational_roots(projection):
        curves = [sp.Poly(e.subs(x, a), y, domain=sp.QQ) for e in (first, second)]
        for b in rational_roots(sp.gcd(*curves)):
            if any(den.subs({x: a, y: b}) == 0 for num, den in parts):
                continue
            if any((eq.lhs - eq.rhs).subs({x: a, y: b}) != 0 for eq in eqs):
                return 'unverified', 'failed exact substitution'
            actual.add((a, b))
    expected = [tuple(map(ev, p)) for p in ans['solutions']]
    if len(actual) != len(expected) or actual != set(expected):
        return 'MISMATCH', f'expected the real pairs {sorted(actual)}'
    return 'ok', None


def real_triple_constraints(polys, vs):
    """Exclude conjugate pairs using the input ideal, without using the answer key."""
    x, y, z = vs
    # V is a square on every real triple. For these families V has at most
    # two values. Prove the relation V²=aV+b by normal-form reduction.
    ideal = sp.groebner(polys, *vs, domain=sp.QQ, order='grevlex')
    v = ideal.reduce(sp.expand(((x-y)*(y-z)*(x-z))**2))[1]
    if not v.free_symbols:
        return [] if v >= 0 else [sp.Integer(1)]
    u = ideal.reduce(sp.expand(v**2))[1]
    a = sp.Poly(u, *vs).LC() / sp.Poly(v, *vs).LC()
    b = sp.expand(u - a*v)
    if b.free_symbols:
        return []
    d = sp.Dummy('d')
    roots = sp.real_roots(d**2 - a*d - b)
    if any(r.is_nonnegative is None for r in roots):
        return []
    return [sp.prod(v-r for r in roots if r.is_nonnegative)]


def exact_triples(eqs, vs, ans, filter_conjugates=False):
    """Solve the original polynomial ideal, keeping all real orders exactly."""
    rows = [eq.lhs - eq.rhs for eq in eqs]
    terms = [sp.together(row).as_numer_denom() for row in rows]
    denominator = sp.prod(d for _, d in terms)
    # A reciprocal variable excludes poles without filtering the answer key.
    variables = list(vs)
    polys = [p for p, _ in terms]
    if denominator.free_symbols:
        inv = sp.Dummy('inv')
        variables.append(inv)
        polys.append(inv * denominator - 1)
    if filter_conjugates and len(variables) == 3:
        polys += real_triple_constraints(polys, vs)
    solutions = sp.solve_poly_system(polys, *variables, strict=True)
    actual = set()
    for point in solutions or []:
        point = point[:len(vs)]
        if any(value.is_real is False for value in point):
            continue
        if any(value.is_real is None for value in point):
            return 'unverified', 'undecidable real coordinate'
        actual.add(tuple(sp.expand(v) for v in point))
    expected = [tuple(sp.expand(ev(q)) for q in p) for p in ans.get('solutions', [])]
    if len(actual) != len(expected) or actual != set(expected):
        return 'MISMATCH', f'real triples {actual}, expected {expected}'
    for point in expected:
        env = dict(zip(vs, point))
        if any(sp.expand(row.subs(env)) != 0 for row in rows):
            return 'MISMATCH', f'failed substitution of {point}'
    return 'ok', None


def system_solutions(eqs, vs):
    # SymPy can fail in Piecewise substitution for e.g. |x|+|y|=5, |x|-|y|=1.
    # Enumerate signs independently of the engine's squaring method. Require
    # finite polynomial branches and recheck the original equations at each point.
    absolute = sorted(set().union(*(eq.atoms(Abs) for eq in eqs)), key=sp.default_sort_key)
    if not absolute or len(absolute) > 2:
        return sp.solve(eqs, vs, dict=True)
    points = set()
    for signs in product((-1, 1), repeat=len(absolute)):
        replacements = {term: s * term.args[0] for term, s in zip(absolute, signs)}
        polys = [(eq.lhs - eq.rhs).xreplace(replacements) for eq in eqs]
        for point in sp.solve_poly_system(polys, *vs, strict=True) or []:
            if any(v.is_real is False for v in point):
                continue
            if any(v.is_real is None for v in point):
                raise ValueError('undecidable real coordinate')
            values = dict(zip(vs, point))
            checks = [simplify(eq.subs(values)) for eq in eqs]
            if any(c not in (S.true, S.false) for c in checks):
                raise ValueError('undecidable substitution')
            if all(checks):
                points.add(point)
    return [dict(zip(vs, p)) for p in points]


def exact_quadratic_practice(t, v, ans):
    """Verify the list of real zeros and poles on the original polynomial.
    None of the keys here need approximating or solving a reciprocal equation.
    The inequalities in these families expose every zero or pole as a boundary.
    """
    relation = ev(t['task'])
    numerator, denominator = sp.together(relation.lhs - relation.rhs).as_numer_denom()
    if t['op'] == 'solve':
        key = FiniteSet(*(ev(root) for root in ans['roots']))
    else:
        key = parse_set(ans['set'])
    boundary = sorted(key.boundary, key=lambda x: N(x, 30))
    if any(sp.expand(b - a).is_positive is not True for a, b in zip(boundary, boundary[1:])):
        return 'unverified', 'boundary ordering'
    for part in [numerator, denominator]:
        polynomial = sp.Poly(part, v, extension=True)
        count = polynomial.sqf_part().count_roots(-oo, oo) if polynomial.degree() else 0
        hits = sum(sp.expand(part.subs(v, endpoint)) == 0 for endpoint in boundary)
        if hits != count:
            return 'MISMATCH', f'{hits} boundaries coincide with zeros of {part}, expected {count}'
    for value in boundary:
        defined = sp.expand(denominator.subs(v, value)) != 0
        if defined and sp.expand(numerator.subs(v, value)) != 0:
            return 'MISMATCH', f'unexpected boundary at {value}'
        included = defined and relation.rel_op in ['==', '<=', '>=']
        if included != (value in key):
            return 'MISMATCH', f'check endpoint at {value}'
    if t['op'] == 'ineq':
        for a, b in zip([-oo] + boundary, boundary + [oo]):
            sample = b - 1 if a == -oo else a + 1 if b == oo else (a+b)/2
            point = Rational(N(sample, 30))
            if not a < point < b:
                return 'unverified', 'could not separate endpoints'
            if bool(relation.subs(v, point)) != (point in key):
                return 'MISMATCH', f'wrong sign at {point}'
    return 'ok', None


def exact_cubic_practice(t, ans):
    """Certify the keys in the original variables, without using the engine's roots."""
    from itertools import permutations

    def real(src):
        return eval(src, dict(NS, root=sp.real_root, cbrt=lambda value: sp.real_root(value, 3)))

    def is_root(value):
        if value.is_real is not True:
            return False
        cosines = value.atoms(cos, sin)
        if not cosines:
            return polynomial.rem(sp.Poly(sp.minimal_polynomial(value, x), x)).is_zero
        if len(cosines) != 1:
            return False
        # A triple-angle identity can be certified without approximating the angle.
        atom, = cosines
        u = sp.Dummy('u')
        r = value.xreplace({atom: u})
        triple = (4*u**3 - 3*u - cos(3*atom.args[0]) if atom.func == cos
                  else 3*u - 4*u**3 - sin(3*atom.args[0]))
        return sp.rem(polynomial.as_expr().subs(x, r).expand(), triple, u) == 0

    def complete(roots):
        if len(roots) != polynomial.count_roots(-oo, oo) or not all(map(is_root, roots)):
            return False
        return all((b-a).is_positive for a, b in zip(roots, roots[1:]))

    def check_key():
        nonlocal polynomial
        if t['op'] == 'system':
            rows = [real(q) for q in t['task']]
            polys = [r.lhs-r.rhs for r in rows]
            points = [tuple(map(real, point)) for point in ans['solutions']]
            if len(rows) == 2:
                if rows[0].lhs != y or rows[1].lhs != y:
                    return False
                polynomial = sp.Poly(rows[1].rhs-rows[0].rhs, x).monic()
                return complete([a for a, b in points]) and all(rows[0].rhs.subs(x, a) == b for a, b in points)
            # Check ideal equality in both directions. Once the original equations
            # fix the three elementary symmetric polynomials, all orders are valid.
            basis = sp.groebner(polys, z, y, x, order='lex', domain=sp.QQ)
            polynomial = sp.Poly(basis[-1], x).monic()
            a, b, c = polynomial.all_coeffs()[1:]
            target = sp.groebner([x+y+z+a, x*y+x*z+y*z-b, x*y*z+c], z, y, x, order='lex', domain=sp.QQ)
            return (basis == target and complete(points[0]) and len(points) == 6
                    and set(points) == set(permutations(points[0])))
        relation = real(t['task'])
        polynomial = sp.Poly(relation.lhs-relation.rhs, x).monic()
        if t['op'] == 'solve':
            return complete(list(map(real, ans['roots'])))
        intervals, ends = [], []
        for part in ans['set'].split(' U '):
            l, h = part[1:-1].split('; ')
            a = -oo if l == '-inf' else real(prep(l))
            b = oo if h == '+inf' else real(prep(h))
            ends.extend(x for x in (a, b) if x.is_finite)
            intervals.append((a, b, part[0] == '[', part[-1] == ']'))
        if not complete(ends):
            return False
        # The roots are simple. Test an interior point in every interval and
        # handle the endpoints separately for non-strict comparisons.
        closed = relation.rel_op in ('<=', '>=')
        expected = []
        for a, b in zip([-oo] + ends, ends + [oo]):
            sample = sp.floor(b)-1 if a == -oo else sp.ceiling(a)+1 if b == oo else (a+b)/2
            if relation.subs(x, sample):
                expected.append((a, b, closed and a != -oo, closed and b != oo))
        return intervals == expected

    polynomial = None
    return ('ok', None) if check_key() else ('MISMATCH', 'cubic practice key')


def verify_study(t, v):
    """Reconstruct each key using SymPy without consulting the solver."""
    from sympy.calculus.util import continuous_domain
    f = ev(t['task'])
    excluded = Union(*(solveset(ev(d), v, S.Reals) for d in t['denominators']))
    # Variable real powers use the positive-base branch. Solve the
    # logarithmic derivative, whose sign is the same as the derivative.
    log_power = None
    if f.is_Pow and f.exp.has(v) and f.base.has(v):
        log_power = f.exp * sp.log(f.base)
        domain = continuous_domain(log_power, v, S.Reals) - excluded
    else:
        domain = continuous_domain(f, v, S.Reals) - excluded
    period = ev(t['period']) if t.get('period') else None
    if period is not None:
        if period <= 0 or sp.trigsimp(f.subs(v, v + period) - f) != 0:
            return 'MISMATCH', 'invalid shift'
        domain = domain.intersect(Interval.Ropen(0, period))
    # singularities also finds removable discontinuities before cancellation.
    poles = sp.singularities(sp.cancel(f), v)
    got = {'domain': domain, 'poles': poles, 'holes': excluded - poles}
    cuts = set(domain.boundary)
    if 'jumps' in t['answer']:
        jumps = []
        for c in excluded:
            left, right = limit(f, v, c, '-'), limit(f, v, c, '+')
            if left.is_finite and right.is_finite and sp.simplify(left-right).is_zero is False:
                jumps.append(c)
        got['jumps'] = FiniteSet(*jumps)
    for angle in f.atoms(sp.asin, sp.acos):
        cuts.update(solveset(angle.args[0]**2 - 1, v, domain))
    for arg in f.atoms(Abs):
        cuts.update(solveset(arg.args[0], v, S.Reals))
    branches, signs = [], {}
    values = EmptySet
    edges = [-oo] + sorted(cuts) + [oo]

    def interior(lo, hi):
        if lo == -oo:
            return hi-1 if hi != oo else S.Zero
        return lo+1 if hi == oo else (lo+hi)/2

    for lo, hi in zip(edges, edges[1:]):
        point = interior(lo, hi)
        if point not in domain:
            continue
        local = f.replace(Abs, lambda a: a * sign(a.subs(v, point)))
        d = diff(log_power if log_power is not None else local, v)
        stationary = solveset(d, v, Interval.open(lo, hi)) if d != 0 else EmptySet
        if stationary != EmptySet and not isinstance(stationary, FiniteSet):
            return 'unverified', str(stationary)
        cuts.update(stationary)
        pieces = [lo] + sorted(stationary) + [hi]
        for left, right in zip(pieces, pieces[1:]):
            slope = sign(d.subs(v, interior(left, right)))
            a = limit(local, v, left, '+')
            b = limit(local, v, right, '-')
            values = Union(values, FiniteSet(a) if slope == 0 else Interval.open(min(a,b), max(a,b)))
            signs.setdefault(left, {})['right'] = slope
            signs.setdefault(right, {})['left'] = slope
            branches.append((left, right, slope))

    if period is not None and S.Zero in domain:
        signs[S.Zero]['left'] = signs[period]['left']
    maxs, mins = [], []
    for c in cuts:
        if c not in domain:
            continue
        values = Union(values, FiniteSet(f.subs(v, c)))
        s = signs.get(c, {})
        if s == {'left': 1, 'right': -1}:
            maxs.append(c)
        if s == {'left': -1, 'right': 1}:
            mins.append(c)
    got.update(range=values, maxima=FiniteSet(*maxs), minima=FiniteSet(*mins))
    for name, slope in [('increasing', 1), ('decreasing', -1), ('constant', 0)]:
        intervals = [Interval.open(a, b) for a, b, s in branches if s == slope]
        bridges = [c for c in cuts if c in domain and signs.get(c) == {'left': slope, 'right': slope}]
        got[name] = Union(FiniteSet(*bridges), *intervals)
    if 'inflections' in t['answer']:
        d2 = diff(f, v, 2)
        got['inflections'] = FiniteSet(*(c for c in solveset(d2, v, domain)
                                          if limit(sign(d2), v, c, '-') * limit(sign(d2), v, c, '+') == -1))
    for name, raw in t['answer'].items():
        # Make rational endpoints exact even when both operands are integers.
        text = re.sub(r'(?<![\w.])(\d+)/(\d+)', r'Rational(\1,\2)', raw)
        expected = EmptySet if raw == '∅' else parse_set(text)
        if got[name].symmetric_difference(expected) != EmptySet:
            return 'MISMATCH', f'{name} {got[name]} vs {expected}'
    return 'ok', None


def check(t):
    op = t['op']
    ans = t.get('answer', {})
    v = Symbol(t.get('v', 'x'), real=True)
    NS[t.get('v', 'x')] = v
    if t['id'].startswith(('gen-cubic-', 'gen-triple-cubic-')):
        return exact_cubic_practice(t, ans)
    if t['id'].startswith(('gen-quad-work-', 'gen-quad-surd-', 'gen-quad-inverse-', 'gen-quad-reciprocal-')):
        return exact_quadratic_practice(t, v, ans)
    if t['id'].startswith('gen-base-'):
        return base_order_check(t, v, ans)
    if t['id'].startswith('gen-phase-trig-'):
        return phase_check(t, ev(t['task']), v, ans)
    if t['id'].startswith('gen-abs-trig-'):
        return abs_trig_check(t, ev(t['task']), v, ans)
    if op == 'solve':
        e = ev(t['task'])
        eq = e if isinstance(e, sp.Equality) else Eq(e, 0)
        dom = S.Reals
        if t.get('interval'):
            dom = Interval(ev(t['interval'][0]), ev(t['interval'][1]))
        sol = real_roots(eq, v, dom)
        if isinstance(sol, sp.ConditionSet) or sample_set(sol) is None:
            return numeric_solve_check(eq, v, t, ans)
        if ans.get('none'):
            return ('ok', None) if sol == EmptySet else ('MISMATCH', str(sol))
        if 'families' in ans:
            got = sample_set(sol)
            if got is None:
                return 'unverified', str(sol)[:80]
            wv = fam_values(ans['families'])
            return roots_verdict(eq, v, got, wv, [sp.Float(q, 30) for q in wv])
        lo, hi = (-1e6, 1e6)
        if t.get('interval'):
            lo, hi = fnum(ev(t['interval'][0])), fnum(ev(t['interval'][1]))
        got = sample_set(sol, lo, hi) if isinstance(sol, (sp.ImageSet, Union)) else sample_set(sol)
        if got is None:
            return 'unverified', str(sol)[:80]
        if t.get('ask') and t['ask'] != 'roots':
            g = sorted(got)
            val = {'min': g[0], 'max': g[-1], 'sum': sum(g), 'count': len(g)}.get(t['ask']) if g else None
            return ('ok', None) if val is not None and close(val, fnum(ev(ans['value']))) else ('MISMATCH', str(g))
        nodes = [ev(r) for r in ans['roots']]
        return roots_verdict(eq, v, got, [fnum(q) for q in nodes], nodes)
    if op == 'ineq':
        rel = ev(t['task'])
        if t['id'].startswith('gen-root-ineq-'):
            return radical_inequality_check(rel, v, ans['set'])
        if 'period' in ans or 'interval' in t:
            return trig_inequality_check(t, rel, v, ans)
        want = parse_set(ans['set'])
        try:
            sol = solve_univariate_inequality(rel, v, relational=False)
        except Exception:
            return numeric_ineq_check(rel, v, want)
        try:
            ok, at = same_set(sol, want)
        except Exception:
            return numeric_ineq_check(rel, v, want)
        if ok:
            return 'ok', None
        return numeric_ineq_check(rel, v, want) if numeric_ineq_check(rel, v, want)[0] == 'ok' else ('MISMATCH', f'{sol} (differs at {at})')
    if op == 'value':
        return ('ok', None) if close(fnum(ev(t['task'])), fnum(ev(ans['value']))) else ('MISMATCH', str(N(ev(t['task']))))
    if op in ('simplify', 'factor'):
        d = simplify(ev(t['task']) - ev(ans['expr']))
        return ('ok', None) if d == 0 else ('MISMATCH', str(d))
    if op == 'diff':
        f = ev(t['task'])
        derivative = diff(f, v, t.get('order', 1))
        if t.get('kind') in ('slope', 'tangent'):
            a = ev(t['at'])
            derivative = derivative.subs(v, a)
            if t['kind'] == 'tangent':
                derivative = f.subs(v, a) + derivative * (v - a)
        d = simplify(derivative - ev(ans['expr']))
        if t['id'].startswith('gen-diff-'):
            return ('ok', None) if d == 0 else ('MISMATCH', str(d)[:120])
        if d == 0:
            return 'ok', None
        pts = [0.37, 1.3, 2.1, -0.7, 3.3]
        diffs = []
        for p in pts:
            try:
                diffs.append(abs(fnum(d.subs(v, p))))
            except Exception:
                pass
        return ('ok', None) if diffs and max(diffs) < 1e-8 else ('MISMATCH', str(d)[:120])
    if op == 'integrate':
        # Differentiate the returned formula and any independently built key.
        # On each open interval where g != 0, log|g| = log(g**2)/2.
        f = ev(t['task'])
        if 'primitive' not in t:
            return 'unverified', 'no primitive'
        for label, src in [('solver', t['primitive']), ('key', ans.get('expr'))]:
            if not src:
                continue
            F = ev(src)
            for term in F.atoms(log):
                if len(term.args) == 1 and term.args[0].func == Abs:
                    u = term.args[0].args[0]
                    F = F.xreplace({term: log(u**2, evaluate=False)/2})
                elif len(term.args) == 1 and term.args[0].has(Abs) and term.args[0].is_nonnegative:
                    F = F.xreplace({term: log(term.args[0]**2, evaluate=False)/2})
            delta = simplify(diff(F, v) - f)
            if delta != 0:
                if delta.is_zero is False:
                    return 'MISMATCH', f'{label}: {str(delta)[:120]}'
                return 'unverified', f'{label}: {str(delta)[:120]}'
        return 'ok', None
    if op == 'integral':
        lo, hi = [ev(s) for s in t['bounds']]
        r = integrate(ev(t['task']), (v, lo, hi))
        if ans.get('diverges') or ans.get('value') in ('inf', '-inf'):
            return ('ok', None) if r in (oo, -oo, sp.zoo) or r.has(oo) else ('MISMATCH', str(r))
        if t['id'].startswith('gen-'):
            if r.has(sp.Integral):
                return 'unverified', 'unevaluated integral'
            delta = simplify(r - ev(ans['value']))
            return ('ok', None) if delta == 0 else ('MISMATCH', str(delta)[:120])
        if r.has(sp.Integral):
            r = sp.Integral(ev(t['task']), (v, lo, hi)).evalf()
        return ('ok', None) if close(fnum(r), fnum(ev(ans['value']))) else ('MISMATCH', str(r))
    if op == 'limit':
        at = ev(t['at'])
        # Compute the sides separately. A failed symbolic computation is
        # not evidence of disagreement between the two limits.
        sides = ['-'] if at == oo else ['+'] if at == -oo else {'left': ['-'], 'right': ['+']}.get(t.get('side'), ['-', '+'])
        values = [limit(ev(t['task']), v, at, direction) for direction in sides]
        if any(value.has(sp.Limit, sp.nan) for value in values) or 'computed' not in t:
            return 'unverified', str(values)[:120]
        for label, want in [('key', ans['value']), ('solver', t['computed'])]:
            if want == 'dne':
                if any(isinstance(value, sp.AccumBounds) for value in values):
                    continue
                if len(values) == 2 and values[0] != values[1] and simplify(values[0] - values[1]).is_zero is False:
                    continue
                return 'MISMATCH', f'{label}: {values}'
            expected = oo if want == 'inf' else -oo if want == '-inf' else ev(want)
            if not all(value == expected or simplify(value - expected) == 0 for value in values):
                return 'MISMATCH', f'{label}: {values} vs {expected}'
        return 'ok', None
    if op == 'study':
        return verify_study(t, v)
    if op == 'extremum':
        f = ev(t['task'])
        lo, hi = [ev(s) for s in t['segment']]
        crit = solveset(diff(f, v), v, Interval(lo, hi))
        pts = [lo, hi]
        if isinstance(crit, FiniteSet):
            pts += list(crit)
        elif crit != EmptySet:
            vals = sample_set(crit, fnum(lo), fnum(hi))
            if vals is None:
                return 'unverified', str(crit)[:80]
            pts += vals
        vals = [fnum(f.subs(v, p)) for p in pts]
        got = max(vals) if t['kind'] == 'max' else min(vals)
        return ('ok', None) if close(got, fnum(ev(ans['value']))) else ('MISMATCH', f'{got}')
    if op == 'system':
        vs = [Symbol(q, real=True) for q in t['vars']]
        for q, s in zip(t['vars'], vs):
            NS[q] = s
        eqs = [ev(s) for s in t['task']]
        if t['id'].startswith('gen-triple-'):
            signed = t['id'].startswith(('gen-triple-high-', 'gen-triple-signs-'))
            return exact_triples(eqs, vs, ans, filter_conjugates=signed)
        if t['id'].startswith('gen-coord-'):
            return exact_coordinate_system(eqs, vs, ans)
        if t['id'].startswith(('gen-power-system-', 'gen-shifted-power-system-', 'gen-vieta-')):
            return exact_power_system(eqs, vs, ans)
        sols = system_solutions(eqs, vs)
        sols = [s for s in sols if all(sp.im(N(s.get(q, 0))) == 0 for q in vs)]
        if ans.get('none'):
            return ('ok', None) if not sols else ('MISMATCH', str(sols))
        got = sorted(tuple(round(fnum(s[q]), 9) for q in vs) for s in sols)
        want = sorted(tuple(round(fnum(ev(q)), 9) for q in s) for s in ans['solutions'])
        return ('ok', None) if len(got) == len(want) and all(all(close(p, q) for p, q in zip(g, w)) for g, w in zip(got, want)) else ('MISMATCH', str(got))
    if op in ('det', 'inv', 'rank', 'eigen', 'linsolve'):
        M = Matrix([[sp.nsimplify(q) for q in row] for row in t['matrix']])
        if op == 'det':
            return ('ok', None) if close(fnum(M.det()), fnum(ev(ans['value']))) else ('MISMATCH', str(M.det()))
        if op == 'rank':
            return ('ok', None) if M.rank() == int(ev(str(ans['value']))) else ('MISMATCH', str(M.rank()))
        if op == 'inv':
            if ans.get('none'):
                return ('ok', None) if M.det() == 0 else ('MISMATCH', 'invertible')
            Mi = M.inv()
            W = Matrix([[ev(q) for q in row] for row in ans['matrix']])
            return ('ok', None) if simplify(Mi - W) == sp.zeros(*M.shape) else ('MISMATCH', str(Mi))
        if op == 'eigen':
            got = sorted(set(round(fnum(q), 9) for q in M.eigenvals()))
            want = sorted(set(round(fnum(ev(q)), 9) for q in ans['values']))
            return ('ok', None) if same_numbers(got, want) else ('MISMATCH', str(M.eigenvals()))
        bb = Matrix([sp.nsimplify(q) for q in t['b']])
        try:
            sol = M.LUsolve(bb)
        except Exception:
            return ('ok', None) if ans.get('none') else ('MISMATCH', 'singular')
        if ans.get('none'):
            return 'MISMATCH', str(sol)
        return ('ok', None) if all(close(fnum(sol[i]), fnum(ev(q))) for i, q in enumerate(ans['x'])) else ('MISMATCH', str(list(sol)))
    if op in ('gcd', 'lcm'):
        from math import gcd
        from functools import reduce
        vals = [int(q) for q in t['args']]
        r = reduce(gcd, vals) if op == 'gcd' else reduce(lambda p, q: p * q // gcd(p, q), vals)
        return ('ok', None) if str(r) == str(ans['value']) else ('MISMATCH', str(r))
    if op == 'argext':
        f = ev(t['task'])
        lo, hi = (-50, 50)
        if t.get('range'):
            lo, hi = [fnum(ev(q)) for q in t['range']]
        df = diff(f, v)
        pts = scan_roots(df, v, lo + 1e-9, hi - 1e-9)
        dfn = num_fn(df, v)
        found = [p for p in pts if (dfn(p - 1e-5) > 0 > dfn(p + 1e-5)) == (t['kind'] == 'max') and (dfn(p - 1e-5) * dfn(p + 1e-5) < 0)]
        want = [fnum(ev(q)) for q in ans['points']]
        return ('ok', None) if same_numbers(found, want) else ('MISMATCH', f'{t["kind"]} at {found}')
    if op == 'series':
        sr = t['series']
        kk = Symbol(sr['k'], integer=True)
        NS[sr['k']] = kk
        r = sp.summation(ev(sr['expr']), (kk, ev(sr['from']), ev(sr['to'])))
        if r.has(sp.Sum):
            return 'unverified', 'SymPy left the sum'
        return ('ok', None) if close(fnum(r), fnum(ev(ans['value']))) else ('MISMATCH', str(r))
    if op == 'ode':
        return ode_check(t['raw'], ev(ans['expr']))
    if op == 'param':
        return param_check(t, ans)
    return 'unverified', f'op {op}'


def main():
    only = sys.argv[sys.argv.index('--id') + 1] if '--id' in sys.argv else None
    prefix = sys.argv[sys.argv.index('--prefix') + 1] if '--prefix' in sys.argv else None
    operation = sys.argv[sys.argv.index('--op') + 1] if '--op' in sys.argv else None
    tasks = json.loads((HERE / 'out' / 'verify.json').read_text())
    counts = {}
    for tk in tasks:
        if operation and tk['op'] != operation:
            continue
        if only and tk['id'] != only:
            continue
        if prefix and not tk['id'].startswith(prefix):
            continue
        if 'error' in tk:
            status, note = 'unverified', tk['error']
        else:
            signal.alarm(20)
            try:
                status, note = check(tk)
            except Timeout:
                status, note = 'unverified', 'timeout'
            except Exception as e:  # noqa: BLE001
                status, note = 'unverified', f'{type(e).__name__}: {e}'[:120]
            finally:
                signal.alarm(0)
        counts[status] = counts.get(status, 0) + 1
        if status == 'MISMATCH' or (only and status != 'ok') or ('--all' in sys.argv and status != 'ok'):
            print(f'{status}  {tk["id"]}  {note}')
    print(' · '.join(f'{k}: {v}' for k, v in sorted(counts.items())))


if __name__ == '__main__':
    main()
