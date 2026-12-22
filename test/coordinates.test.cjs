const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function solve(task, expected) {
    const result = E.solveSystem2(task);
    assert.ok(result.ok, task);
    assert.deepEqual(
        result.solutions.map((p) => result.vars.map((v) => E.toText(p[v], { lang: 'en' })).join(',')),
        expected,
        task,
    );
    assert.equal(result.check.length, expected.length);
    for (const c of result.check) assert.ok(c.ok && c.items.length === 2 && c.items.every((i) => i.ok), task);
    for (const lang of ['en', 'ru']) {
        const problem = task.replace(';', lang === 'en' ? ' and ' : ' и ');
        const answer = E.localize(result, lang).answer.text;
        assert.equal(E.checkSolution([problem, answer], { lang }).complete, true, problem + ' → ' + answer);
    }
    return result;
}

test('independent exponential coordinates, shifts, fractional exponents and reciprocal bases', () => {
    solve('2^x+3^y=17;2^x-3^y=-1', ['3,2']);
    solve('2^(x+1)+2^(y-1)=5;2^(x+y)=4', ['-1,3', '1,1']);
    solve('2^(x/2)+3^y=7;2^(x/2)-3^y=1', ['4,1']);
    solve('(1/2)^x+3^y=7;(1/2)^x-3^y=1', ['-2,1']);
    solve('2^x+2^y=6;2^(-x)+2^(-y)=3/4', ['1,2', '2,1']);
    solve('2^x+2^y=10;2^(x-y)=4', ['3,1']);
    solve('2^x+2^y=10;x+y=4', ['1,3', '3,1']);
    solve('2^x-2^y=6;x-y=2', ['3,1']);
    solve('4^x+4^y=4;4^x-4^y=0', ['1/2,1/2']);
    solve('2^x+y=7;2^x-y=1', ['2,3']);
});
test('the explanation preserves the substituted equations and recovers each pair separately', () => {
    const task = '2^u+2^v=10;2^(u+v)=16';
    const r = solve(task, ['1,3', '3,1']);
    const intro = r.steps.find((s) => s.rule === 'coordinate-substitution');
    assert.deepEqual(
        intro.data.definitions.map((n) => n.lhs.name),
        ['s', 't'],
    );
    assert.equal(intro.data.conditions.length, 2);
    const reduced = r.steps.find((s) => s.rule === 'coordinate-system');
    assert.equal(reduced.data.equations.length, 2);
    assert.equal(E.localize(reduced, 'en').sub[0].tex, '2^{u + v} = 2^{u} \\cdot 2^{v} = st');
    assert.equal(r.steps.filter((s) => s.rule === 'coordinate-inverse').length, 2);
    assert.deepEqual(E.solveSystem2(task, null, { steps: false }).steps, []);
    for (const lang of ['en', 'ru']) {
        const hint = E.localize(E.checkSolution(task.replace(';', ' and ')), lang).hint;
        assert.match(hint, /s = 2\^\{u\}.*t = 2\^\{v\}/);
        assert.doesNotMatch(hint, /u = 1|v = 3/);
    }
});
test('positive exponential images, unrestricted log values and undefined quotients', () => {
    const r = solve('4^x-2^x=2;2^y=4', ['1,2']);
    assert.match(
        E.localize(r, 'en')
            .steps.map((s) => s.tex)
            .join(' '),
        /-1 \\le 0/,
    );
    solve('2^x+2^y=5;2^x-2^y=7', []);
    solve('2^x+2^y=4;2^x-2^y=4', []);
    solve('2^x+log_3(y)=3;2^x*log_3(y)=-4', ['2,1/3']);
    solve('2^x+2^y=5;(2^x*2^y-4)/(2^x-1)=0', ['2,0']);
    solve('log_2(x)+log_2(y)=3;log_2(x)/log_2(y)=2', ['4,2']);
});
test('affine arguments and related bases share the same logarithmic coordinate', () => {
    solve('log_2(2x-1)+log_2(3-y)=3;log_2(2x-1)*log_2(3-y)=2', ['3/2,-1', '5/2,1']);
    solve('log_2(x)+log_2(y)=5;log_4(x)*log_4(y)=3/2', ['4,8', '8,4']);
    solve('log_2(x)+log_2(y)=2;log_2(2x)-log_2(y)=1', ['2,2']);
    solve('log_(1/2)(x)+log_3(y)=1;log_(1/2)(x)-log_3(y)=-3', ['2,9']);
    solve('log_2(x)-log_2(y)=2;xy=16', ['8,2']);
    solve('log_2(x)-log_2(y)=2;log_2(xy)=4', ['8,2']);
});
test('symbolic inverse images compare by monotonicity and can be used in case headings', () => {
    solve('2^x+2^y=8;2^(x+y)=15', ['log_2(3),log_2(5)', 'log_2(5),log_2(3)']);
    solve('ln(x)+ln(y)=5;ln(x)*ln(y)=6', ['e^2,e^3', 'e^3,e^2']);
    solve('exp(x)+exp(y)=4;exp(x)-exp(y)=2', ['ln(3),0']);
    const work = 'ln(x)+ln(y)=5 and ln(x)*ln(y)=6\nu=ln(x) and v=ln(y)\nu=2:\n  v=3\n  (e^2;e^3)\nu=3:\n  v=2\n  (e^3;e^2)';
    assert.equal(E.checkSolution(work).complete, true);
    assert.equal(E.checkSolution(work.replace('u=2:', 'u=4:')).checks[1].code, 'empty-case');
    const problem = '2^x+2^y=8 and 2^(x+y)=15';
    assert.equal(E.checkSolution(problem + '\n(log_2(3);log_2(5))').checks[0].code, 'lost-pairs');
    assert.notEqual(E.checkSolution(problem + '\n(log_2(-3);log_2(5))').kind, 'correct');
});
test('a logarithm of a product keeps the negative branch unless positive factors were established', () => {
    const problem = 'log_2(xy)=3;log_2(x/y)=1';
    const r = solve(problem, ['-4,-2', '4,2']);
    assert.equal(r.steps[0].rule, 'invert-system-rows');
    const work = problem.replace(';', ' and ') + '\nlog_2(x)+log_2(y)=3 and log_2(x)-log_2(y)=1\n(4;2)';
    const check = E.checkSolution(work);
    assert.equal(check.firstIssueLine, 2);
    assert.equal(check.checks[0].code, 'lost-pairs');
    assert.match(E.localize(check, 'en').checks[0].feedback, /negative/);
    assert.match(E.localize(check, 'ru').checks[0].feedback, /отрицательн/);
    solve('log_2((x^2-1)/(x-1))=1;y^2=1', []);
    solve('log_2(x^2-1)=log_2(y);y^2=1', ['-sqrt(2),1', 'sqrt(2),1']);
    solve('log_2(x^2)=2;log_3(y^2)=2', ['-2,-3', '-2,3', '2,-3', '2,3']);
    solve('2^(x^2+y^2)=32;3^(xy)=9', ['-2,-1', '-1,-2', '1,2', '2,1']);
    solve('2^(x^2)=4^y;x+y=4', ['-4,8', '2,2']);
});
test('a stated domain is checked on all inputs even when it keeps every solution', () => {
    const first = 'log_2(x-1)+log_2(y+2)=5 and log_2(x-1)*log_2(y+2)=6\n\n';
    const tail = '\n\nu=log_2(x-1) and v=log_2(y+2)\nu+v=5 and uv=6\n(5;6) or (9;2)';
    for (const domain of ['Domain: y>-2 and x>1', 'ОДЗ: x-1>0 и y+2>0', 'Domain: x>1; y>-2']) {
        const r = E.checkSolution(first + domain + tail);
        assert.equal(r.checks[0].code, 'stated-domain');
        assert.equal(r.complete, true);
    }
    for (const domain of ['x>1', 'x>=1 and y>-2', 'x>2 and y>-2', 'x>1 and y>0']) {
        const r = E.checkSolution(first + 'Domain: ' + domain + tail);
        assert.equal(r.firstIssueLine, 3);
        assert.equal(r.checks[0].code, 'wrong-domain');
    }
});
test('numbered edits inside nested cases retain physical lines, definitions and missing pairs', () => {
    const work =
        '2^x+2^y=10 and 2^(x+y)=16\n\nu=2^x>0 and v=2^y>0\nu+v=10 and uv=16\n1) v=10-u\n2) u(10-u)=16\n2) u=2 or u=8\n\nu=2:\n  v=8\n  x=1:\n    2^y=8\n    y=3\n\nu=8:\n  v=2\n  x=3:\n    2^y=2\n    y=1';
    for (const lang of ['ru', 'en']) {
        const text = lang === 'ru' ? work.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ').replaceAll('\n', '\r\n') : work;
        const grade = (s) => E.checkSolution(s, { lang });
        assert.equal(grade(text).complete, true);
        assert.equal(grade(text.replace('    y=1', '    y=2')).firstIssueLine, 19);
        const missing = grade(text.slice(0, text.lastIndexOf('u=8:')));
        assert.equal(missing.kind, 'conditional');
        assert.equal(missing.checks.find((c) => c.code === 'missing-cases').lostPairs.length, 1);
        assert.equal(grade(text.replace('u=2^x>0', 'u=2^x>2')).checks[0].code, 'substitution-domain');
    }
});
test('unsupported changes of variables and hidden holes never become certified pairs', () => {
    for (const task of [
        '2^x+3^x=5;2^y=4',
        '2^(x/x)+2^y=4;2^x+2^y=4',
        'log_x(y)=1;log_y(x)=1',
        'log_2(x)+log_2(y)=3;log_2(x+1)*log_2(y)=2',
        '2^x+2^y=3;2^(x+1)+2^(y+1)=6',
    ]) {
        assert.equal(E.solveSystem2(task).kind, 'unsupported', task);
    }
    const falseDomain = 'x^2=1 and y=1\nu=log_2(x); v=2^y';
    assert.equal(E.checkSolution(falseDomain).checks[0].code, 'substitution-domain');
});
test('all five generators round-trip their independently constructed keys at three levels in English and Russian', () => {
    const families = E.TASK_KINDS.filter((s) => s.startsWith('coord-'));
    assert.equal(families.length, 5);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 120; seed++) {
                const { task, answer } = E.generateTask(family, { seed, level });
                const r = E.solveSystem2(task, null, { steps: false });
                assert.equal(r.kind, 'solutions', task);
                assert.equal(r.solutions.length, answer.solutions.length, task);
                for (const lang of ['en', 'ru']) {
                    const input = task.replace(';', lang === 'en' ? ' and' : ' и');
                    const pairs = answer.solutions.map((p) => '(' + p.join(';') + ')').join(lang === 'en' ? ' or ' : ' или ');
                    const grade = E.checkSolution([input, pairs], { lang, steps: false });
                    assert.equal(grade.complete, true, task + ' → ' + pairs);
                }
            }
});
