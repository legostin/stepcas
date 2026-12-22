// Compare two checkouts on the same generated questions. Use exact radical
// differences for finite endpoints, including open/closed and unbounded ends.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const familyPattern = /^quad-(?:surd|work|reciprocal|inverse)-/;
export async function evaluateWith(root) {
    const file = (name) => pathToFileURL(path.resolve(root, 'src', name)).href;
    const engine = await import(file('index.js'));
    const { add, neg } = await import(file('core/ast.js'));
    const { radicalSign } = await import(file('solve/surd.js'));
    const same = (u, v) => radicalSign(add(u, neg(v))) === 0;
    const endpoint = (a, b) => (a && b ? same(a.node, b.node) : a === b);
    const interval = (a, b) => a.loC === b.loC && a.hiC === b.hiC && endpoint(a.lo, b.lo) && endpoint(a.hi, b.hi);
    return ({ task, op, answer }) => {
        const result = (op === 'solve' ? engine.solveEquation : engine.solveInequality)(task, 'x', { steps: false });
        if (!result.ok) return 'unsupported';
        if (result.numeric || result.approx || result.roots?.some((r) => r.approxOnly) || result.signChart?.points.some((p) => p.approx)) return 'approximate';
        if (op === 'solve') {
            const roots = answer.roots.map((x) => engine.parse(x));
            if (roots.length !== result.roots.length || !roots.every((x) => result.roots.some((r) => same(r.node, x)))) return 'mismatch';
        } else {
            const key = engine.parseIntervalSet(answer.set);
            if (key.parts.length !== result.set.parts.length || !key.parts.every((p, i) => interval(p, result.set.parts[i]))) return 'mismatch';
        }
        for (const lang of ['en', 'ru']) {
            const text = engine.localize(result, lang).answer.text;
            if (!engine.checkSolution([task, text], { lang, steps: false }).complete) return 'copy-failed';
        }
        return 'exact';
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const root = process.argv[2] ?? fileURLToPath(new URL('../', import.meta.url));
    const grade = await evaluateWith(root);
    const tasks = JSON.parse(fs.readFileSync(new URL('./gen/generated.json', import.meta.url), 'utf8')).filter((t) => familyPattern.test(t.topic));
    const counts = { total: tasks.length };
    for (const task of tasks) {
        const verdict = grade(task);
        counts[verdict] = (counts[verdict] ?? 0) + 1;
    }
    console.log(JSON.stringify(counts));
    if (!tasks.length || (!process.argv[2] && counts.exact !== tasks.length)) process.exitCode = 1;
}
