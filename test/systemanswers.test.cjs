// Use the generator's key rather than the solver output. The changed answer
// differs by exactly one point, so we know which coordinates should be reported.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const systems = require('../bench/gen/generated.json').filter((t) => t.op === 'system');

test('each generated system accepts its key and identifies one lost or extra tuple in both languages', async (t) => {
    const { checkSolution, parse } = await import('../src/index.js');
    const { includesPair } = await import('../src/solve/pairs.js');
    assert.ok(systems.length);
    let correct = 0;
    let changed = 0;
    for (const task of systems) {
        const vars = task.vars ?? ['x', 'y'];
        const points = task.answer.solutions;
        const point = (values) => Object.fromEntries(vars.map((v, i) => [v, parse(String(values[i]), { lang: 'en' })]));
        const extra = vars.map((_, i) => String(12345 + i));
        assert.equal(includesPair(points.map(point), point(extra)), false, task.id);
        for (const lang of ['en', 'ru']) {
            const ru = lang === 'ru';
            const start = task.task.replaceAll(';', ru ? ' и' : ' and') + (ru ? '\r\n\r\n\t' : '\n\n  ');
            function grade(answer) {
                const tuples = answer.map((p) => '(' + p.join(ru ? '; ' : ', ') + ')');
                return checkSolution(start + (tuples.join(ru ? ' или ' : ' or ') || '∅'), { lang });
            }
            const label = task.id + ' ' + lang;
            const original = grade(points);
            assert.equal(original.kind, 'correct', label);
            assert.equal(original.complete, true, label);
            correct++;
            function verify(answer, field, expected) {
                const result = grade(answer);
                const where = label + ' ' + field;
                assert.equal(result.kind, 'incorrect', where);
                assert.equal(result.firstIssueLine, 3, where);
                const step = result.checks[0];
                assert.equal(step[field].length, 1, where);
                assert.equal(includesPair(step[field], point(expected)), true, where);
                assert.equal(step[field === 'addedPairs' ? 'lostPairs' : 'addedPairs']?.length ?? 0, 0, where);
                changed++;
            }
            verify([...points, extra], 'addedPairs', extra);
            if (points.length) verify(points.slice(1), 'lostPairs', points[0]);
        }
    }
    t.diagnostic(systems.length + ' systems, ' + correct + ' complete answers and ' + changed + ' changed answers');
});
