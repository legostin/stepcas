// The practice menu shares the task generators with the solvers. The three levels of
// quadratic systems teach distinct methods, so each can be selected directly.
const choices = [
    ['linear-eq', 'Linear equations', 'Линейные уравнения'],
    ['quadratic-eq', 'Quadratic equations', 'Квадратные уравнения'],
    ['exp-eq', 'Exponential equations', 'Показательные уравнения'],
    ['log-eq', 'Logarithmic equations', 'Логарифмические уравнения'],
    ['radical-eq', 'Radical equations', 'Иррациональные уравнения'],
    ['rational-eq', 'Rational equations', 'Дробные уравнения'],
    ['abs-eq', 'Absolute value equations', 'Уравнения с модулем'],
    ['linear-ineq', 'Linear inequalities', 'Линейные неравенства'],
    ['quad-ineq', 'Quadratic inequalities', 'Квадратные неравенства'],
    ['rat-ineq', 'Rational inequalities', 'Дробные неравенства'],
    ['log-ineq', 'Logarithmic inequalities', 'Логарифмические неравенства'],
    ['exp-ineq', 'Exponential inequalities', 'Показательные неравенства'],
    ['linear-system', 'Linear systems', 'Линейные системы'],
    ['nonlinear-system', 'Sum and product', 'Сумма и произведение'],
    ['quadratic-system', 'Independent signs', 'Независимые знаки', 1],
    ['quadratic-system', 'Circle and hyperbola', 'Окружность и гипербола', 2],
    ['quadratic-system', 'Two circles', 'Две окружности', 3],
    ['nested-system', 'Fourth roots', 'Корни четвёртой степени', 1],
    ['nested-system', 'Circle and parabola', 'Окружность и парабола', 2],
    ['nested-system', 'Four intersections with a parabola', 'Четыре пересечения с параболой', 3],
];

export const TOPICS = choices.map(([family, en, ru, level]) => ({ id: level ? family + '-' + level : family, family, en, ru, level }));
export const PRACTICE_FAMILIES = [...new Set(TOPICS.map((t) => t.family))];

// Preserve the original syntax (including denominators). Only take the problem line,
// never a student's attempt, even when the latter is invalid.
export function workedProblem(check, input) {
    const first = check.steps[0]?.data;
    if (first?.kind !== 'start' || first.header) return null;
    const q = input.split(/\r\n?|\n/)[first.line - 1]?.trim();
    if (!q) return null;
    if (first.join === 'and' && check.vars && first.branches.every((n) => n?.type === 'rel' && n.op === '=')) {
        const equations = q.split(/\s+(?:and|и)\s+|\s*∧\s*/i);
        return equations.length === first.branches.length ? { mode: 'system', fields: { q: equations.join('\n') } } : null;
    }
    if (first.join || !['rel', 'chain'].includes(first.node?.type) || first.node.op === '!=') return null;
    return { mode: first.node.op === '=' ? 'equation' : 'inequality', fields: { q, v: check.v } };
}

export function practiceInput(mode, fields, lang) {
    if (mode === 'system')
        return fields.q
            .split(/[;\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(lang === 'ru' ? ' и ' : ' and ');
    if ((mode === 'equation' || mode === 'inequality') && !fields.interval && !fields.complex && !/[;\n]/.test(fields.q)) {
        const q = fields.q.trim();
        // solveEquation accepts a bare expression as an equation with zero on the right.
        return mode === 'equation' && !q.includes('=') ? q + ' = 0' : q;
    }
    return null;
}
