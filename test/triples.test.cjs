const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E, radicalSign;
before(async () => {
    E = await import('../src/index.js');
    ({ radicalSign } = await import('../src/solve/surd.js'));
});

const ordered = 'x+y+z=6;xy+xz+yz=11;xyz=6';
const powers = 'x^2+y^2=5;y^2+z^2=13;x^2+z^2=10';
const products = 'xy=2;xz=3;yz=6';
const spheres = 'x^2+y^2+z^2=14;(x-2)^2+y^2+z^2=14;x^2+(y-4)^2+z^2=14';
const nested =
    'x+y+z=6 and xy+xz+yz=11 and xyz=6\n\nx=1:\n  y+z=5 and yz=6\n  1) z=5-y\n  2) y^2-5y+6=0\n  D=25-24=1\n  y_1=2\n  y_2=3\n  y=y_1:\n    z=5-2\n    z=3\n  y=y_2:\n    z=5-3\n    z=2\n\nx=2:\n  y+z=4 and yz=3\n  (1, 3) or (3, 1)\n\nx=3:\n  y+z=3 and yz=2\n  y=1:\n    z=2\n  y=2:\n    z=1';
const cubic =
    'x+y+z=6 and x^2+y^2+z^2=14 and x^3+y^3+z^3=36\nS=x+y+z=6\nP=(S^2-14)/2=11\nQ=(36-S^3+3SP)/3=6\nt^3-S*t^2+P*t-Q=0\n(t-1)(t-2)(t-3)=0\nt_1=1, t_2=2, t_3=3\n\nx=t_1:\n  (2, 3) or (3, 2)\n\nx=t_2:\n  (1, 3) or (3, 1)\n\nx=t_3:\n  (1, 2) or (2, 1)';
const question = (s) => s.replaceAll(';', ' and ');
function review(input, lang = 'en') {
    const text = lang === 'ru' ? input.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ').replaceAll('Domain:', 'ОДЗ:').replaceAll('\n', '\r\n') : input;
    return E.localize(E.checkSolution(text, { lang }), lang);
}
const exact = (a, b) => radicalSign(E.add(a, E.neg(b))) === 0;
function certify(task, r, count) {
    assert.ok(r.ok, task);
    assert.equal(r.solutions.length, count, task);
    const rows = task.split(';').map((n) => E.parse(n));
    for (const p of r.solutions) {
        assert.deepEqual(Object.keys(p), r.vars, task);
        for (const row of rows) {
            const diff = E.substitute(E.add(row.lhs, E.neg(row.rhs)), p);
            assert.equal(radicalSign(diff), 0, task);
        }
    }
    for (const lang of ['en', 'ru']) {
        const result = E.localize(r, lang);
        const work = review(question(task) + '\n' + result.answer.text, lang);
        assert.equal(work.complete, true, task + ' → ' + result.answer.text);
    }
}
test('a symmetric system keeps multiplicity and all distinct orderings, including zero and negative roots', () => {
    for (const [task, count] of [
        [ordered, 6],
        ['x+y+z=6;x^2+y^2+z^2=14;x^3+y^3+z^3=36', 6],
        ['x+y+z=0;xy+xz+yz=-2;xyz=0', 6],
        ['x+y+z=4;xy+yz+xz=5;xyz=2', 3],
        ['x+y+z=-3;xy+yz+xz=3;xyz=-1', 1],
        ['x+y+z=0;xy+yz+xz=1;xyz=1', 0],
        ['2xyz=12;3x+3y+3z=18;2xy+2xz+2yz=22', 6],
    ]) {
        const r = E.solveSystem3(task);
        certify(task, r, count);
        assert.equal(r.method, 'symmetric');
        assert.ok(r.steps.some((s) => s.rule === 'triple-cubic'));
        assert.equal(r.steps.at(-1).final, true);
        assert.ok(r.steps.some((s) => s.rule === (count ? 'triple-orders' : 'triple-nonreal')));
    }
    const other = E.solveSystem3('u+v+w=6;uv+uw+vw=11;uvw=6', ['w', 'u', 'v']);
    assert.deepEqual(Object.keys(other.solutions[0]), ['w', 'u', 'v']);
    const letters = 'S+P+Q=6;S^2+P^2+Q^2=14;S^3+P^3+Q^3=36';
    const sums = E.localize(E.solveSystem3(letters), 'en').steps[0];
    assert.match(sums.tex, /A = P \+ Q \+ S = 6/);
    assert.match(sums.text, /A\^3-3AB\+3C/);
    const work = review(question(letters) + '\nA=6\nB=(A^2-14)/2=11\nC=6\nt^3-A*t^2+B*t-C=0');
    assert.deepEqual(
        work.checks.map((c) => c.code),
        ['symmetric-value', 'symmetric-value', 'symmetric-value', 'triple-cubic'],
    );
    assert.deepEqual(E.solveSystem3(ordered, null, { steps: false }).steps, []);
    assert.equal(E.solveSystem2(ordered).kind, 'unsupported');
});
test('power substitutions distinguish independent choices, a single odd root, a zero and an impossible square', () => {
    for (const [input, count] of [
        [powers, 8],
        ['(x-1)^2+(y+1)^2=5;(y+1)^2+z^2=13;(x-1)^2+z^2=10', 8],
        ['x^4+y^4=17;y^4+z^4=97;x^4+z^4=82', 8],
        ['x^3+y^2=-4;y^2+z^2=13;x^3+z^2=1', 4],
        ['x^2=2;y^2=3;z^2=5', 8],
        ['x^2=0;y^2=4;z^2=1', 4],
        ['x^2+y^2=1;y^2+z^2=5;x^2+z^2=2', 0],
    ]) {
        const r = E.solveSystem3(input);
        certify(input, r, count);
        assert.ok(r.steps.find((s) => s.rule === 'triple-linear').sub.length);
        assert.equal(r.steps.flatMap((s) => [s, ...(s.sub ?? [])]).filter((s) => s.final).length, 1);
    }
});
test('three products fix the other signs and never license division by zero', () => {
    for (const [task, count] of [
        [products, 2],
        ['xy=-6;yz=-15;xz=10', 2],
        ['xy=1;xz=2;yz=3', 2],
        ['xy=1;xz=1;yz=-1', 0],
        ['xy=0;xz=1;yz=-1', 0],
    ])
        certify(task, E.solveSystem3(task), count);
    for (const task of ['xy=0;xz=0;yz=0', 'xy=0;xz=1;yz=0']) assert.equal(E.solveSystem3(task).kind, 'unsupported');
    const work = 'xy=6 and xz=10 and yz=-15\nx^2=6*10/(-15)=-4<0\n∅';
    assert.equal(review(work).complete, true);
    const bad = review(work.replace('-4<', '-5<'));
    assert.equal(bad.firstIssueLine, 2);
    assert.equal(bad.checks[0].code, 'wrong-triple-power');
});
test('a constant pivot, a difference of equations and a split into all real roots give complete reductions', () => {
    for (const [input, count, rule] of [
        [spheres, 2, 'triple-difference'],
        [spheres.replaceAll('=14', '=5'), 1, 'triple-difference'],
        [spheres.replaceAll('=14', '=4'), 0, 'triple-difference'],
        ['x+y+z=0;x^2+y^2=5;xy=2', 4, 'triple-isolate'],
        ['z=xy;x^2+y^2=5;z=2', 4, 'triple-isolate'],
        ['x^2=4;xy=-10;xz=12', 2, 'triple-split'],
        ['x^2=1;y^2=x;z^2=y', 2, 'triple-isolate'],
    ]) {
        const r = E.solveSystem3(input);
        certify(input, r, count);
        assert.ok(
            r.steps.some((s) => s.rule === rule),
            input,
        );
        assert.ok(r.check.every((c) => c.ok && c.items.length === 3));
    }
});
test('the original denominators restrict complete triples, including after an explicit domain declaration', () => {
    const task = 'x+y+z=6;xy+xz+yz=11;(xyz-6)/(x+y-3)=0';
    const r = E.solveSystem3(task);
    certify(task, r, 4);
    assert.ok(r.steps.some((s) => s.rule === 'triple-exclude'));
    const answer = E.localize(r, 'en').answer.text;
    for (const lang of ['en', 'ru']) {
        const q = question(task);
        const extra = review(q + '\n3) xyz=6', lang);
        assert.equal(extra.checks[0].addedPairs.length, 2);
        assert.equal(review(q + '\nDomain: x+y!=4', lang).checks[0].code, 'wrong-domain');
        const prefix = q + '\nDomain: x+y!=3\n3) xyz=6\n';
        assert.equal(review(prefix + answer, lang).complete, true);
        assert.equal(review(prefix + answer + ', (1,2,3)', lang).firstIssueLine, 4);
    }
    const pole = '(x-1)(x-2)/(x-1)=0;y+z=4;yz=3';
    certify(pole, E.solveSystem3(pole), 2);
});
test('the auxiliary cubic checks each coefficient, factor, index and permutation', () => {
    for (const lang of ['ru', 'en']) {
        assert.ok(review(cubic, lang).complete);
        assert.equal(review(cubic.split('\n\n')[0], lang).complete, false);
        for (const [from, to, line, code] of [
            ['S=x+y+z', 'S=x+y-z', 2, 'wrong-symmetric-value'],
            ['3SP', '2SP', 4, 'wrong-symmetric-value'],
            ['+P*t', '-P*t', 5, 'wrong-cubic'],
            ['(t-3)', '(t-2)', 6, 'wrong-cubic'],
            ['t_3=3', 't_3=2', 7, 'cubic-multiplicity'],
            ['t_2=2', 't_2=4', 7, 'wrong-cubic-root'],
        ]) {
            const r = review(cubic.replace(from, to), lang);
            assert.equal(r.firstIssueLine, line, from);
            assert.equal(r.checks.find((c) => c.line === line).code, code, from);
        }
        const prefix = question(ordered) + '\nt^3-6t^2+11t-6=0\n';
        assert.match(review(prefix, lang).hint, lang === 'ru' ? /Разложите/ : /Factor/);
        assert.match(review(prefix + 't_1=1', lang).hint, lang === 'ru' ? /остальные множители/ : /other factors/);
        assert.match(review(prefix + 't=1 or t=2 or t=3', lang).hint, lang === 'ru' ? /перестановки/ : /ordering/);
        assert.equal(review(prefix + 't=1 or t=3', lang).checks.at(-1).code, 'missing-cubic-root');
        assert.notEqual(review(prefix + 't=1 and t=2 and t=3', lang).valid, true);
        assert.notEqual(review(prefix + 't_1=1 or t_2=2', lang).valid, true);
    }
});
test('local numbering and two nested headers preserve the fixed coordinates and physical lines', () => {
    for (const lang of ['ru', 'en']) {
        for (const work of [nested, nested.replaceAll('  ', '\t'), nested.replaceAll('\n', '\n\n')]) {
            const r = review(work, lang);
            assert.ok(r.complete);
            assert.equal(r.checks.length, work.split('\n').filter(Boolean).length - 1);
        }
        const wrong = review(nested.replace('z=5-2', 'z=5-1'), lang);
        assert.equal(wrong.firstIssueLine, 11);
        assert.equal(wrong.checks.find((s) => s.line === 11).addedPairs.length, 1);
        for (const [input, count] of [
            [nested.split('\nx=3:')[0], 2],
            [nested.split('  y=2:\n    z=1')[0], 1],
        ]) {
            const r = review(input, lang);
            assert.equal(r.kind, 'conditional');
            assert.equal(r.checks.find((c) => c.code === 'missing-cases').lostPairs.length, count);
        }
        const work = question(products) + '\nx=1:\n  y=2\n  z=3\nx=-1:\n  y=-2\n  z=-3';
        assert.ok(review(work, lang).complete);
        assert.equal(review(work.replace('  y=2', '  y=4'), lang).firstIssueLine, 3);
        assert.equal(review(work.replace('  z=3', ''), lang).complete, false);
        assert.equal(review(question(products) + '\nx=±1 and y=±2 and z=±3', lang).checks[0].addedPairs.length, 6);
    }
});
test('a derived square admits both signs and nested arithmetic uses only the fixed coordinates', () => {
    const work = 'xy=2 and xz=3 and yz=6\nx^2=2*3/6=1\nx=±1\n\nx=1:\n  y=2/x=2/1=2\n  z=3/x=3/1=3\n\nx=-1:\n  y=2/x=2/(-1)=-2\n  z=3/x=3/(-1)=-3';
    for (const lang of ['en', 'ru']) {
        assert.ok(review(work, lang).complete);
        assert.ok(review(work.replace('x=±1', 'x=1 or x=-1'), lang).complete);
        assert.ok(review(work.replace('x=±1', 'x_1=1\nx_2=-1').replace('x=1:', 'x=x_1:').replace('x=-1:', 'x=x_2:'), lang).complete);
        assert.ok(review(work.replace('y=2/x=2/1=2', 'y=2/x\n  y=2').replace('z=3/x=3/1=3', 'z=6/y=6/2\n  z=3'), lang).complete);
        assert.equal(review(work.split('\n\n')[0], lang).complete, false);
        for (const wrong of ['x=1', 'x=±2', 'x=-1 or x=2']) {
            const r = review(work.replace('x=±1', wrong), lang);
            assert.equal(r.firstIssueLine, 3);
            assert.equal(r.checks[1].code, 'wrong-power-roots');
        }
        const bad = review(work.replace('2/(-1)', '2/1'), lang);
        assert.equal(bad.firstIssueLine, 10);
        assert.equal(bad.checks.find((c) => c.line === 10).code, 'triple-arithmetic');
        assert.equal(review(work.replace('z=3/x=3/1=3', 'z=6/y=6/3=3'), lang).firstIssueLine, 7);
        assert.notEqual(review(work.replace('y=2/x=2/1=2', 'y=6/z=2'), lang).complete, true);
    }
});
test('underdetermined, out-of-scope and malformed inputs never produce a guessed list', () => {
    for (const task of ['x+y=1;xy=0', 'x=1;y+z=1;y+z=1', 'x^2=1;x=1;y+z=2', 'x+y+z=0;xy+xz+yz=-3;x^9+y^9+z^9=1', 'x^2+y^2+z^2=1;sin(x)=y;y=z'])
        assert.equal(E.solveSystem3(task).kind, 'unsupported', task);
    assert.equal(E.solveSystem3('x+y=; y+z=2;z+x=3').kind, 'invalid');
    assert.equal(E.solveSystem3(ordered, ['x', 'x', 'z']).kind, 'unsupported');
});
test('every symmetric monomial orbit through total degree eight expands back to the original polynomial', async () => {
    const { symmetricRows } = await import('../src/solve/symmetric3.js');
    const xyz = ['x', 'y', 'z'];
    const labels = { S: 'S', P: 'P', Q: 'Q' };
    const row = new Map([
        ['100', E.Q.ONE],
        ['010', E.Q.ONE],
        ['001', E.Q.ONE],
    ]);
    for (let a = 1; a <= 8; a++)
        for (let b = 0; b <= a; b++)
            for (let c = 0; c <= b && a + b + c <= 8; c++) {
                const order = [
                    [a, b, c],
                    [a, c, b],
                    [b, a, c],
                    [b, c, a],
                    [c, a, b],
                    [c, b, a],
                ];
                const orbit = new Map(order.map((d) => [d.join(''), E.Q.ONE]));
                const inputs = [orbit, row, row];
                const reduced = symmetricRows(inputs, xyz, labels);
                const replace = Object.fromEntries(reduced.definitions.map((n) => [n.lhs.name, n.rhs]));
                const original = E.add(...[...orbit.keys()].map((k) => E.mul(...xyz.map((v, i) => (Number(k[i]) ? E.pow(E.sym(v), Number(k[i])) : E.num(1))))));
                const residual = E.expand(E.add(original, E.neg(E.substitute(reduced.equations[0].lhs, replace))));
                assert.equal(E.numValue(residual)?.isZero(), true, [a, b, c].join(','));
            }
    assert.equal(symmetricRows([row, row, new Map([['200', E.Q.ONE]])], xyz, labels), null);
});
test('higher symmetric reductions consider every cubic, remove nonreal branches and obey the original domain', () => {
    for (const [task, count] of [
        ['x+y+z=6;x^2+y^2+z^2=14;x^6+y^6+z^6=794', 6],
        ['x+y+z=0;x^2+y^2+z^2=14;x^6+y^6+z^6=794', 12],
        ['x+y+z=6;xy+xz+yz=11;(x-y)^2*(x-z)^2*(y-z)^2=4', 6],
        ['x+y+z=6;xy+xz+yz=11;1/x+1/y+1/z=11/6', 6],
        ['(x+y+z-6)/(z-2)=0;x^2+y^2+z^2=14;x^6+y^6+z^6=794', 4],
        ['x^2+y^2+z^2=14;x^4+y^4+z^4=98;x^6+y^6+z^6=794', 48],
        ['x^2+y^2+z^2=5;x^4+y^4+z^4=17;x^6+y^6+z^6=65', 24],
        ['x^2+y^2+z^2=6;x^4+y^4+z^4=18;x^6+y^6+z^6=66', 24],
        ['x^2+y^2+z^2=2;x^4+y^4+z^4=6;x^6+y^6+z^6=8', 0],
        ['x^2+y^2+z^2=12;x^4+y^4+z^4=48;x^6+y^6+z^6=192', 8],
    ]) {
        const r = E.solveSystem3(task);
        certify(task, r, count);
        assert.equal(r.method, 'symmetric');
        assert.ok(r.steps.some((s) => s.rule === 'triple-invariants'));
    }
    const sixth = E.solveSystem3('x+y+z=6;x^2+y^2+z^2=14;x^6+y^6+z^6=794');
    assert.equal(sixth.steps.filter((s) => s.rule === 'triple-cubic').length, 2);
    assert.equal(sixth.steps.filter((s) => s.rule === 'triple-nonreal').length, 1);
    // 1, 2, 8 is one order, but another cubic has three irrational real
    // roots. A partial list would certify an incomplete answer.
    const twoCubics = '(x+y+z)^2=121;xy+xz+yz=26;xyz=16';
    certify(twoCubics, E.solveSystem3(twoCubics), 12);
    const order = 'x+y+z=0;xy+xz+yz=-3;xyz=1';
    certify(order, E.solveSystem3(order), 6);
    assert.notEqual(review(question(twoCubics) + '\n(1,2,8)').valid, true);
});
test('Newton identities, sign branches and product arithmetic stay local and report the first changed line', () => {
    const sixth =
        'x+y+z=6 and x^2+y^2+z^2=14 and x^6+y^6+z^6=794\nS=6\nP=(S^2-14)/2=11\np_2=S^2-2P=14\np_3=S*p_2-P*S+3Q\np_4=S*p_3-P*p_2+Q*S\np_5=S*p_4-P*p_3+Q*p_2\np_6=S*p_5-P*p_4+Q*p_3=794\nQ^2+168Q-1044=0\nQ=6 or Q=-174\n\nQ=-174:\n  t^3-6t^2+11t+174=0\n  D=-874796<0\n  ∅\n\nQ=6:\n  t^3-6t^2+11t-6=0\n  D=4>0\n  (t-1)(t-2)(t-3)=0\n  t_1=1, t_2=2, t_3=3\n  (1,2,3) or (1,3,2) or (2,1,3) or (2,3,1) or (3,1,2) or (3,2,1)';
    const split =
        '(x+y+z)^2=36 and xy+xz+yz=11 and x^2*y^2*z^2=36\nS^2=36\nP=11\nQ^2=36\nS=±6\n\nS=6:\n  Q=6\n  t^3-6t^2+11t-6=0\n  (1,2,3) or (1,3,2) or (2,1,3) or (2,3,1) or (3,1,2) or (3,2,1)\n\nS=-6:\n  Q=-6\n  t^3+6t^2+11t+6=0\n  (-1,-2,-3) or (-1,-3,-2) or (-2,-1,-3) or (-2,-3,-1) or (-3,-1,-2) or (-3,-2,-1)';
    const signs =
        'x^2+y^2+z^2=14 and x^4+y^4+z^4=98 and x^6+y^6+z^6=794\nS=x^2+y^2+z^2=14\nP=(S^2-98)/2=49\nQ=(794-S^3+3SP)/3=36\nt^3-S*t^2+P*t-Q=0\n(t-1)(t-4)(t-9)=0\nt_1=1, t_2=4, t_3=9\n(x=±1 and y=±2 and z=±3) or (x=±1 and y=±3 and z=±2) or (x=±2 and y=±1 and z=±3) or (x=±2 and y=±3 and z=±1) or (x=±3 and y=±1 and z=±2) or (x=±3 and y=±2 and z=±1)';
    const coupled =
        'xy+yz=8 and xy+xz=5 and xz+yz=9\nu=xy\nv=xz\nw=yz\nu+w=8\nu+v=5\nv+w=9\nxy=(8+5-9)/2=2\nxz=5-2=3\nyz=8-2=6\nx^2=u*v/w=2*3/6=1\nx=±1\n\nx=1:\n  y=2/x=2\n  z=3/x=3\nx=-1:\n  y=2/x=-2\n  z=3/x=-3';
    for (const lang of ['en', 'ru']) {
        for (const w of [sixth, split, signs, coupled]) assert.equal(review(w, lang).complete, true, w);
        for (const [w, before, after, line, code] of [
            [sixth, '3Q', '2Q', 5, 'wrong-symmetric-value'],
            [sixth, '-P*p_4', '+P*p_4', 8, 'wrong-symmetric-value'],
            [sixth, 'Q=6 or Q=-174', 'Q=6 or Q=174', 10, 'wrong-coefficient-list'],
            [sixth, 'D=-874796', 'D=-874797', 14, 'wrong-cubic-discriminant'],
            [split, 'S=-6:', 'S=-7:', 12, 'wrong-coefficient-case'],
            [coupled, 'u*v/w', 'u*v*w', 11, 'wrong-triple-power'],
            [coupled, '8+5-9', '8+5+9', 8, 'wrong-pairwise-product'],
        ]) {
            const r = review(w.replace(before, after), lang);
            assert.equal(r.firstIssueLine, line, before);
            assert.equal(r.checks.find((c) => c.line === line).code, code);
        }
        const short = review(split.split('\nS=-6:')[0], lang);
        assert.equal(short.kind, 'conditional');
        assert.equal(short.checks.find((c) => c.code === 'missing-cases').lostPairs.length, 6);
        const lost = review(signs.replace('x=±1', 'x=1'), lang);
        assert.equal(lost.checks.at(-1).lostPairs.length, 4);
        assert.equal(review(sixth.replace('  ∅', '  (1,2,3)'), lang).firstIssueLine, 15);
        assert.equal(review(coupled.split('\nx^2=')[0], lang).complete, false);
    }
});
test('indexed coefficients distinguish the quadratic discriminant from each cubic and can name a case', () => {
    const sample =
        'x+y+z=6 and x^2+y^2+z^2=14 and x^6+y^6+z^6=794\nS=6\nP=(S^2-14)/2=11\np_2=S^2-2P=14\np_3=S*p_2-P*S+3Q\np_4=S*p_3-P*p_2+Q*S\np_5=S*p_4-P*p_3+Q*p_2\np_6=S*p_5-P*p_4+Q*p_3=794\nQ^2+168Q-1044=0\nD=168^2+4*1044=32400\nQ_1=(-168-180)/2=-174\nQ_2=(-168+180)/2=6\n\nQ=Q_1:\n  t^3-6t^2+11t+174=0\n  D=-874796<0\n  ∅\n\nQ=Q_2:\n  t^3-6t^2+11t-6=0\n  D=4>0\n  (t-1)(t-2)(t-3)=0\n  t_1=1, t_2=2, t_3=3\n  (1,2,3) or (1,3,2) or (2,1,3) or (2,3,1) or (3,1,2) or (3,2,1)';
    for (const lang of ['en', 'ru']) {
        const r = review(sample, lang);
        assert.ok(r.complete);
        const codes = r.checks.filter((c) => c.code.includes('discriminant')).map((c) => c.code);
        assert.deepEqual(codes, ['quadratic-discriminant', 'cubic-discriminant', 'cubic-discriminant']);
        for (const [from, to, line] of [
            ['168Q-1044', '167Q-1038', 9],
            ['32400', '32500', 10],
            ['Q_2=(-168+180)/2=6', 'Q_2=-174', 12],
            ['D=-874796', 'D=-874795', 16],
            ['D=4>0', 'D=4<0', 21],
        ]) {
            assert.equal(review(sample.replace(from, to), lang).firstIssueLine, line, from);
        }
        const prefix = question(ordered) + '\np^3-6p^2+11p-6=0\n';
        assert.equal(review(prefix + 'p_1=1, p_2=2, p_3=3', lang).checks.at(-1).code, 'cubic-index');
        assert.equal(review(prefix + 'p_1=6', lang).kind, 'incorrect');
    }
});
test('all fourteen practice families have exact complete keys and copyable answers in both languages across 2520 combinations', () => {
    const families = E.TASK_KINDS.filter((s) => s.startsWith('triple-'));
    assert.equal(families.length, 14);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 60; seed++) {
                const { task, vars, answer } = E.generateTask(family, { level, seed });
                const result = E.solveSystem3(task, null, { steps: false });
                certify(task, result, answer.solutions.length);
                const remaining = [...result.solutions];
                for (const point of answer.solutions) {
                    const expected = point.map((x) => E.parse(x));
                    const pos = remaining.findIndex((p) => vars.every((v, i) => exact(p[v], expected[i])));
                    assert.ok(pos >= 0, task + ' ' + point.join(', '));
                    remaining.splice(pos, 1);
                }
            }
});
