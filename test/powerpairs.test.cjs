const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

const all = ['-2,-1', '-2,1', '-1,-2', '-1,2', '1,-2', '1,2', '2,-1', '2,1'];
const independent = 'x^4+y^4=17; x^2*y^2=4';
const linked = 'x^4+y^4=17; xy=-2';
const ordered = (solutions, vars = ['x', 'y']) => solutions.map((p) => vars.map((v) => E.toText(p[v])).join(','));

function solve(task, expected) {
    const result = E.solveSystem2(task);
    assert.equal(result.ok, true, task);
    assert.deepEqual(ordered(result.solutions, result.vars), expected, task);
    assert.equal(result.check.length, expected.length);
    for (const c of result.check) {
        assert.ok(c.ok && c.items.length === 2 && c.items.every((i) => i.ok), task);
    }
    for (const lang of ['en', 'ru']) {
        const line = task.replace(/;\s*/, lang === 'en' ? ' and ' : ' и ');
        const answer = E.localize(result, lang).answer.text;
        assert.ok(E.checkSolution([line, answer], { lang }).complete, line + ' → ' + answer);
    }
    return result;
}

test('even powers reduce to a smaller system with a separate back substitution for each pair', () => {
    const r = solve(independent, all);
    const intro = r.steps.find((s) => s.rule === 'system-powers');
    assert.deepEqual(
        intro.data.definitions.map((n) => E.toText(n.rhs)),
        ['x^2', 'y^2'],
    );
    assert.ok(r.steps.find((s) => s.rule === 'system-power-reduction').sub.length);
    assert.equal(
        r.steps.some((s) => s.rule === 'system-power-condition'),
        false,
    );
    assert.deepEqual(
        r.steps.filter((s) => s.rule === 'system-power-back').map((s) => s.data.kept.length),
        [4, 4],
    );
    assert.equal(r.steps.filter((s) => s.rule === 'system-power-excluded').length, 2);
    for (const lang of ['ru', 'en']) {
        const hint = E.localize(E.checkSolution(independent.replace(';', ' and')), lang).hint;
        assert.match(hint, /u = x\^\{2\}.*v = y\^\{2\}/);
        assert.match(hint, lang === 'ru' ? /неотрицательны/ : /nonnegative/);
    }
});

test('raising a signed product leaves four extraneous combinations for the original equations to reject', () => {
    const r = solve(linked, ['-2,1', '-1,2', '1,-2', '2,-1']);
    assert.ok(r.steps.some((s) => s.rule === 'system-power-condition'));
    assert.deepEqual(
        r.steps.filter((s) => s.rule === 'system-power-back').map((s) => s.data.kept.length),
        [2, 2],
    );
    solve('x^8+y^8=257; xy=2', ['-2,-1', '-1,-2', '1,2', '2,1']);
});

test('zero has just one preimage and both routes to an empty set have an explanation', () => {
    solve('x^4+y^4=16; xy=0', ['-2,0', '0,-2', '0,2', '2,0']);
    solve('x^4+y^4=0; x^2*y^2=0', ['0,0']);
    const negative = solve('x^4+y^4=1; x^4-y^4=3', []);
    assert.ok(negative.steps.some((s) => s.rule === 'system-power-excluded'));
    const none = solve('x^4+y^4=17; xy=4', []);
    assert.ok(none.steps.some((s) => s.rule === 'system-power-empty'));
});

test('recover shifted roots on either side of rational centers and preserve denominator exclusions', () => {
    solve('(x-1)^4+(y+2)^4=17; (x-1)(y+2)=2', ['-1,-3', '0,-4', '2,0', '3,-1']);
    solve('(2x-1)^4+(2y+1)^4=17; (2x-1)(2y+1)=2', ['-1/2,-1', '0,-3/2', '1,1/2', '3/2,0']);
    solve(
        'x^4+y^4=17; (x^2*y^2-4)/(x-1)=0',
        all.filter((p) => !p.startsWith('1,')),
    );
});

test('sixth and eighth powers, alternative names and exact nested roots', () => {
    solve('x^6+y^6=65; x^2+y^2=5', all);
    solve('x^8+y^8=257; x^4+y^4=17', all);
    const r = solve('u^4+v^4=17; uv=2', ['-2,-1', '-1,-2', '1,2', '2,1']);
    assert.deepEqual(
        r.steps.find((s) => s.rule === 'system-powers').data.definitions.map((d) => d.lhs.name),
        ['s', 't'],
    );
    solve('x^4+y^4=5; xy=sqrt(2)', ['-sqrt(2),-1', '-1,-sqrt(2)', '1,sqrt(2)', 'sqrt(2),1']);
    solve('x^4+y^4=2; xy=0', ['-2^(1/4),0', '0,-2^(1/4)', '0,2^(1/4)', '2^(1/4),0']);
});

test('dependent equations, unknown real signs and unsupported exponents do not certify a finite set', () => {
    for (const task of ['x^4+y^4=2; 2x^4+2y^4=4', 'x^4+y^4=17; xy=sin(1)', 'x^18+y^18=262145; xy=2']) {
        assert.equal(E.solveSystem2(task).kind, 'unsupported', task);
    }
});

const nested = `x^4+y^4=17 and x^2*y^2=4

  u=x^2; u>=0
  v=y^2; v>=0
u^2+v^2=17 and uv=4

1) (u+v)^2=25
1) u+v=5
1) v=5-u
2) u(5-u)=4
2) (u-1)(u-4)=0
2) u=1 or u=4

u=1:
  v=4
  x=1:
    y=±2
  x=-1:
    y=±2

u=4:
  v=1
  x=2:
    y=±1
  x=-2:
    y=±1`;
test('nested headings, blank lines and indentation preserve source lines and report the missing coordinates', () => {
    for (const lang of ['en', 'ru']) {
        const work = lang === 'en' ? nested : nested.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ');
        assert.ok(E.checkSolution(work, { lang }).complete);
        const short = E.checkSolution(work.slice(0, work.indexOf('  x=-2:')), { lang });
        assert.equal(short.complete, false);
        assert.equal(short.kind, 'conditional');
        assert.equal(short.firstIssueLine, 23);
        const gap = short.checks.find((c) => c.code === 'missing-cases');
        assert.deepEqual(ordered(gap.lostPairs).sort(), ['-2,-1', '-2,1']);
        const wrong = E.checkSolution(work.replace('x=-1:\n    y=±2', 'x=-1:\n    y=2'), { lang });
        assert.equal(wrong.firstIssueLine, 19);
        assert.equal(wrong.kind, 'incorrect');
        assert.deepEqual(ordered(wrong.checks.find((c) => c.code === 'lost-pairs').lostPairs), ['-1,-2']);
    }
});

test('the original product sign must survive a change of variables before work is complete', () => {
    const work = `x^4+y^4=17 and xy=2
u=x^2
v=y^2
u^2+v^2=17 and uv=4
u^2+v^2=17 and uv=4 and xy>=0
u+v=5 and uv=4 and xy>=0
(1,2) or (2,1) or (-1,-2) or (-2,-1)`.split('\n');
    const pending = E.checkSolution(work.slice(0, 4));
    assert.equal(pending.kind, 'conditional');
    assert.equal(pending.complete, false);
    assert.equal(pending.checks[2].code, 'squared');
    assert.equal(pending.checks[2].addedPairs.length, 4);
    const checked = E.checkSolution(work);
    assert.ok(checked.complete);
    assert.equal(checked.checks[3].code, 'verified');
    assert.equal(E.checkSolution(work.join('\n').replace('xy>=0', 'xy<=0')).kind, 'incorrect');
});

test('a power edit requires the same companion equation and a genuine even power', () => {
    const start = 'x^4+y^4=17 and xy=-2';
    for (const [d, b] of [
        [2, 4],
        [4, 16],
        [8, 256],
    ]) {
        const check = E.checkSolution([start, '2) x^' + d + '*y^' + d + '=' + b, '2) xy=-2']);
        assert.deepEqual(
            check.checks.map((c) => c.code),
            ['squared', 'verified'],
        );
    }
    const wrong = E.checkStep('x+y=5 and x-y=1', '1) x^2=9').checks[0];
    assert.equal(wrong.code, 'extra-pairs');
    assert.equal(wrong.kind, 'incorrect');
});

test('nested substitutions and solving y separately for each x preserve the original coordinates', () => {
    for (const work of [
        `x^4+y^4=17 and xy=-2

u=x^4
v=y^4
u+v=17 and uv=16 and xy<=0

x=1:
  y=-2/1
  y=-2
x=-1:
  y=-2/(-1)
  y=2
x=2:
  y=-2/2
  y=-1
x=-2:
  y=-2/(-2)
  y=1`,
        `x^8+y^8=257 and x^4+y^4=17

  u=x^2
  v=y^2
u^4+v^4=257 and u^2+v^2=17

  s=u^2
  t=v^2
s^2+t^2=257 and s+t=17
1) st=16
2) t=17-s
1) s(17-s)=16
1) s=1 or s=16

s=1:
  t=16
  u=1 and v=4
  x=±1 and y=±2

s=16:
  t=1
  u=4 and v=1
  x=±2 and y=±1`,
    ]) {
        assert.ok(E.checkSolution(work).complete);
    }
    const shifted = `(x-1)^4+(y+2)^4=17 and (x-1)^2*(y+2)^2=4

  u=(x-1)^2
  v=(y+2)^2
u^2+v^2=17 and uv=4
1) u+v=5

u=1:
  v=4
  (x=0 or x=2) and (y=0 or y=-4)

u=4:
  v=1
  (x=-1 or x=3) and (y=-1 or y=-3)`;
    assert.ok(E.checkSolution(shifted).complete);
    const wrong = E.checkSolution(shifted.replace('v=(y+2)', 'v=(y-2)'));
    assert.equal(wrong.firstIssueLine, 5);
    assert.equal(wrong.kind, 'incorrect');
});

test('generated power systems use independent keys and detect a single omitted pair at all levels', () => {
    for (const family of ['power-system', 'shifted-power-system']) {
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 6; seed++) {
                const { task, answer } = E.generateTask(family, { level, seed });
                const keys = answer.solutions.map((p) => p.join(','));
                assert.equal(keys.length, family === 'power-system' ? (level === 1 ? 4 : 8) : level === 2 ? 8 : 4);
                const r = E.solveSystem2(task, null, { steps: false });
                assert.deepEqual(ordered(r.solutions).sort(), [...keys].sort(), task);
                const incomplete = keys
                    .slice(1)
                    .map((k) => '(' + k + ')')
                    .join(' or ');
                const check = E.checkStep(task.replace(';', ' and'), incomplete).checks[0];
                assert.equal(check.code, 'lost-pairs', task);
                assert.deepEqual(ordered(check.lostPairs), [keys[0]]);
            }
    }
});
