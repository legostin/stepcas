// A temporary letter must preserve the original real solutions, including inside a branch.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

const quartic = 'x^4-5x^2+4=0';
const steps = [quartic, 't=x^2', 't^2-5t+4=0'];

test('substitution, indented cases and the original written trees survive both languages and blank lines', () => {
    for (const [lang, word, or] of [
        ['ru', 'пусть', 'или'],
        ['en', 'let', 'or'],
    ]) {
        const work = [quartic, '', word + ' t=x²', steps[2], 't=1 ' + or + ' t=4', '', 't=1:', '  x^2=1', '  x=±1', '', 't=4:', '\tx=±2'];
        const r = E.checkSolution(work.join('\r\n'), { lang });
        assert.equal(r.complete, true);
        assert.equal(r.v, 'x');
        assert.equal(r.checks[0].code, 'substitution');
        assert.equal(r.checks[1].code, 'substituted');
        assert.match(r.checks[0].feedback.in(lang), /ge 0/);
        assert.equal(r.checks.at(-1).caseLine, 11);
        assert.equal(r.checks.at(-1).line, 12);
        assert.ok(E.nodeEquals(r.steps[1].data.node, E.parse('t=x^2')));
        assert.ok(E.nodeEquals(r.steps[2].data.node, E.parse(steps[2])));
        assert.equal(r.steps[2].data.set.parts.length, 4);
        work[8] = '  x=1';
        const wrong = E.checkSolution(work, { lang, steps: false });
        assert.equal(wrong.kind, 'incorrect');
        assert.equal(wrong.firstIssueLine, 9);
        assert.ok(wrong.checks.find((c) => c.line === 9).lost.equals('{-1}'));
    }
});

test('the same temporary roots can be listed, split into numbered parts or given as a set', () => {
    for (const line of ['t=1 or t=4', 't=1; t=4', 't=1, 4', 't∈{1;4}', 't in {1,4}', 't \\in \\{1,4\\}']) {
        const r = E.checkSolution([...steps, line], { lang: 'en' });
        assert.equal(r.valid, true, line);
        assert.equal(r.complete, false, line);
        assert.match(r.hint.en, /original/);
        assert.match(r.hint.ru, /исходным/);
        assert.equal(E.checkSolution([...steps, line, '{-2;-1;1;2}'], { lang: 'en' }).complete, true, line);
    }
    const r = E.checkSolution([...steps, 't=1; t=4', '1) x=±1', '2) x=±2']);
    assert.equal(r.complete, true);
    assert.equal(r.checks.at(-1).code, 'back-substitution');
    assert.equal(E.checkSolution([...steps, 't=1:', '  x=±1']).kind, 'conditional');
    assert.equal(E.checkSolution(['x=1', E.parse('t=x'), E.parse('t=1')]).complete, false);
    assert.equal(E.checkSolution(['x=1', 't=x', 't=1', 'x=1']).complete, true);
});

test('incorrect transformations expose the first real loss even if a later line is correct', () => {
    const r = E.checkSolution([...steps, 't=1 or t=3', 'x=±1 or x=±2']);
    assert.equal(r.kind, 'incorrect');
    assert.equal(r.firstIssueLine, 4);
    assert.ok(r.checks[2].lost.equals('{-2;2}'));
    assert.ok(r.checks[2].added.equals('{-sqrt(3);sqrt(3)}'));
    assert.equal(E.checkSolution([...steps, 't=1 or t=4', '1) x=±2', '2) x=±1']).firstIssueLine, 5);
    const guard = E.checkSolution('x^4+x^2-2=0\nt=x^2; t>=0\nt^2+t-2=0\nt=1 or t=-2\nt=1\nx=±1');
    assert.equal(guard.complete, true);
    assert.equal(guard.checks[2].code, 'unreachable');
    assert.match(guard.checks[2].feedback.ru, /не даёт/);
    assert.match(guard.checks[2].feedback.en, /no real/);
});

test('domains and explicit restrictions are checked before any simplification', () => {
    for (const [q, definition, lost] of [
        ['x^2=4', 't=sqrt(x)', '{-2}'],
        ['x^2=x', 't=1/x', '{0}'],
        ['x^2=x', 'let t=x/x', '{0}'],
        ['x^2=x', 't=x²; t>0', '{0}'],
        ['x^2=4', 't=ln(x)', '{-2}'],
        ['x<=2', 't=sqrt(x)', '(-inf;0)'],
    ]) {
        const r = E.checkStep(q, definition);
        assert.equal(r.kind, 'incorrect', definition);
        assert.equal(r.checks[0].code, 'substitution-domain');
        assert.ok(r.checks[0].lost.equals(lost), definition);
    }
    for (const value of ['sqrt(x)', '1/(x+2)']) {
        const r = E.checkStep('x^2=4 and y=x', 'u=' + value);
        assert.equal(r.kind, 'incorrect');
        assert.equal(r.checks[0].lostPairs.length, 1);
        assert.match(r.checks[0].feedback.en, /-2/);
    }
    assert.equal(E.checkSolution('x^2=4\nt=1/x\nt=±1/2\nx=±2').complete, true);
    assert.equal(E.checkStep('x^2=4', 't=1/(x-x)').valid, null);
    assert.equal(E.checkStep('x^2=4 and y=x', 't=sin(x)').valid, null);
});

test('a new letter is local to its block and can depend on earlier definitions', () => {
    const work = ['x^2=1', 'x=1:', '  let t=x-1', '  t=0', '  x=1', 'x=-1:', '  let t=x+1', '  t=0', '  x=-1'];
    assert.equal(E.checkSolution(work).complete, true);
    assert.equal(E.checkSolution([...work, 't=0']).valid, null);
    assert.equal(E.checkSolution('x^2=4\nt=x^2:\n  u=t^2\n  u=16\n  t=4\n  x=±2').complete, true);
    for (const line of ['let t=x', 'let x=x+1', 'пусть u=u+1', 'let i=x', 'let a=y+1', 'let u=4']) {
        const r = E.checkSolution([...steps, line]);
        assert.equal(r.kind, 'invalid', line);
        assert.equal(r.firstIssueLine, 4);
    }
    assert.equal(E.checkSolution('x^2=4\nt=x^2\nt=4\nu=t+1\nu=5\nx=±2').complete, true);
    const large = E.checkSolution(['x=1', 'a=x+x', 'b=a+a', 'c=b+b', 'd=c+c', 'f=d+d', 'g=f+f', 'h=g+g', 'j=h+h']);
    assert.equal(large.valid, null);
});

test('preimages preserve open, closed and infinite ends, unions and the domain of the map', () => {
    for (const [problem, name, set, answer] of [
        ['x^4-5x^2+4<=0', 't=x^2', 't∈[1;4]', '[-2;-1]∪[1;2]'],
        ['x^2>1', 't=x^2', 't∈(1;+inf)', 'x<-1 or x>1'],
        ['x^2!=1', 't=x^2', 't∈[0;1)∪(1;+inf)', 'x!=1 and x!=-1'],
        ['x!=0', 't=1/x', 't∈ℝ', 'x!=0'],
    ])
        assert.equal(E.checkSolution([problem, name, set, answer]).complete, true, set);
    assert.equal(E.checkSolution('x^2<=4\nt=x²\nt∈[0;4)').firstIssueLine, 3);
});

test('an unresolved squaring stays conditional across a substitution', () => {
    const work = ['sqrt(x+6)=x', 'x+6=x^2', 't=x+1'];
    assert.equal(E.checkSolution(work).kind, 'conditional');
    const r = E.checkSolution([...work, 't=4', 'x=3']);
    assert.equal(r.complete, true);
    assert.equal(r.checks[2].code, 'verified');
});

test('two auxiliary letters preserve untouched equations, exact pairs and case coverage', () => {
    const start = ['sqrt(x)+sqrt(y)=5 and x+y=13', 'u=sqrt(x)', 'v=sqrt(y)', 'u+v=5 and u^2+v^2=13', '2) uv=6', '1) v=5-u', '2) u(5-u)=6', '2) u=2 or u=3'];
    const first = ['u=2:', '  v=3', '  x=4 and y=9'];
    const second = ['u=3:', '  v=2', '  x=9 and y=4'];
    const r = E.checkSolution([...start, ...first, ...second]);
    assert.equal(r.complete, true);
    assert.deepEqual(r.vars, ['x', 'y']);
    assert.ok(E.nodeEquals(r.steps[4].data.branches[0], E.parse('u+v=5')));
    assert.equal(E.checkSolution([...start, ...first]).kind, 'conditional');
    assert.equal(E.checkSolution([...start, ...first, 'u=3:', '  v=3', second[2]]).firstIssueLine, 13);
    assert.equal(E.checkSolution([...start, 'u=2 and v=3 or u=3 and v=2']).complete, false);
    assert.equal(E.checkSolution([...start, '(4,9) or (9,4)']).complete, true);
});

test('an exact shift reduces powers of affine expressions and preserves multiplicities', () => {
    for (const [q, v, count, mult] of [
        ['(x^2+2x)^2-5(x^2+2x)+2=0', 'x', 4, 1],
        ['(2x-1)^4-5(2x-1)^2+2=0', 'x', 4, 1],
        ['(x+1)^6+5(x+1)^3+2=0', 'x', 2, 1],
        ['(z+1)^8-8(z+1)^4+16=0', 'z', 2, 2],
        ['(x-3)^10-5(x-3)^5+2=0', 'x', 2, 1],
        ['(x+1)^12-5(x+1)^6+2=0', 'x', 4, 1],
        ['(x+1)^4+1=0', 'x', 0, 1],
    ]) {
        const r = E.solveEquation(q, v);
        assert.equal(r.numeric, false, q);
        const step = r.steps.find((s) => s.rule === 'shift-variable');
        assert.ok(step, q);
        assert.match(step.title.ru, /замену/);
        assert.match(step.title.en, /Set/);
        if (v === 'z') assert.match(step.title.en, /u =/);
        assert.equal(r.roots.length, count, q);
        const p = E.Poly.fromNode(E.parse(q), v);
        for (const root of r.roots) {
            assert.equal(root.mult, mult, q);
            assert.ok(!root.approxOnly && Number.isFinite(root.approx));
            assert.ok(p.divmod(root.minPoly).r.isZero(), q);
        }
    }
    const near = E.solveEquation('(x+1)^4-5(x+1)^2+x+2=0');
    assert.ok(!near.steps.some((s) => s.rule === 'shift-variable'));
});

test('both substitution generators have exact independent answers, matching hints and detectable omissions', () => {
    for (const family of ['shifted-power-eq', 'function-substitution-eq'])
        for (const level of [1, 2, 3]) {
            for (const task of E.generateSet(family, { level, count: 12, seed: 117 })) {
                const { roots } = task.answer;
                const answer = roots.map((x) => 'x=' + x);
                const solution = E.solveEquation(task.task);
                assert.ok(!solution.numeric && solution.roots.length === roots.length, task.task);
                const hint = E.checkSolution(task.task).hint;
                assert.match(hint.en, /quadratic in/, task.task);
                assert.match(hint.ru, /замену/, task.task);
                assert.equal(E.checkStep(task.task, answer.join(' or ')).complete, true, task.task);
                assert.equal(E.checkStep(task.task, answer.slice(1).join(' или ')).valid, false, task.task);
            }
        }
});

test('restrictions on a named quantity use just the active branch or every pair of a system', () => {
    const local = E.checkSolution('x=0 or x=2\n2)\n  t=1/x\n  t=1/2\n  x=2');
    assert.equal(local.complete, true);
    assert.equal(E.checkStep('x^2=4 and y=x', 't=x^2; t>=4').valid, true);
    const wrong = E.checkStep('x^2=4 and y=x', 't=x^2; t>4');
    assert.equal(wrong.valid, false);
    assert.equal(wrong.checks[0].lostPairs.length, 2);
    const source = '    пусть t=x+';
    const broken = E.checkStep('x^2=1', source);
    assert.equal(broken.kind, 'invalid');
    assert.equal(broken.pos, source.indexOf('+'));
});
