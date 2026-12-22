// Search the local example library independently of the current editor and the maths worker.
import { EXAMPLES } from './examples.js';
import { MODES } from './modes.js';
import { tabsRu, labelsRu } from './labels.js';

export const REVIEWS = [
    { id: '', en: 'All', ru: 'Все' },
    { id: 'correct', en: 'Correct', ru: 'Верные' },
    { id: 'incorrect', en: 'Mistakes', ru: 'С ошибкой' },
    { id: 'conditional', en: 'Check candidates', ru: 'Нужна проверка' },
];

export function exampleName(id, example, lang) {
    if (lang !== 'ru') return example.tag;
    if (id === 'system' && example.tag === 'linear') return 'линейная';
    if (id === 'numbers' && example.tag === 'inverse') return 'обратное число';
    return example.ru ?? labelsRu[example.tag] ?? example.tag;
}

// Input normalisation affects only search. The original task and its spelling
// are preserved when the user selects a result.
function normal(s) {
    return s
        .toLowerCase()
        .replaceAll('ё', 'е')
        .replace(/(^|\s)пусть\s+/g, '$1let ')
        .replaceAll('−', '-')
        .replaceAll('²', '^2')
        .replaceAll('³', '^3')
        .replaceAll('⁴', '^4')
        .replace(/[′’]/g, "'")
        .replace(/[×·]/g, '*')
        .replaceAll('≤', '<=')
        .replaceAll('≥', '>=')
        .replaceAll('≠', '!=')
        .replaceAll('π', 'pi')
        .replace(/√\s*([a-z]|\d+)/g, 'sqrt($1)')
        .replaceAll('√', 'sqrt')
        .replace(/\|([^|\n]+)\|/g, 'abs($1)')
        .replace(/\s+/g, ' ')
        .trim();
}

function math(s) {
    return s
        .replace(/\s+(?:and|и)\s+|∧/g, ';')
        .replace(/\s+(?:or|или)\s+|∨/g, '∨')
        .replaceAll(' ', '');
}

function indexEntry(mode, example, index) {
    const { f, tag } = example;
    const options = mode.fields.flatMap((fd) => (fd.type === 'select' ? fd.options.filter(([key]) => key === f[fd.key]).map(([, label]) => label) : []));
    const names = [mode.label, tabsRu[mode.id], tag, exampleName(mode.id, example, 'ru'), ...options, ...options.map((k) => labelsRu[k])];
    const formula = math(normal(mode.id === 'system' ? f.q.replaceAll('\n', ';') : f.q));
    if (mode.id === 'check' && /\n\s*(?:let\s+)?[a-w]\s*=[^\n]*[xy]/i.test(f.q)) names.push('substitution change of variable замена переменной пусть let');
    if ((mode.id === 'inequality' || mode.id === 'check') && /[<>≤≥]/.test(f.q.split('\n')[0]) && f.q.split('\n')[0].includes('sqrt'))
        names.push('radical inequality squaring domain sign case split иррациональное неравенство корень одз возведение в квадрат знаки случаи');
    const task = f.q.split('\n')[0];
    if (mode.id === 'study' || (mode.id === 'check' && /^study\(/.test(task))) {
        names.push(
            'function study graph range monotonicity extrema derivative исследование функции график область значений монотонность экстремумы производная',
        );
        if (/a(sin|cos|tan|cot)\(/.test(task))
            names.push(
                'inverse trigonometry arcsine arccosine arctangent arccotangent обратные тригонометрические арксинус арккосинус арктангенс арккотангенс',
            );
        else if (/(sin|cos|tan|cot)\(/.test(task)) names.push('trigonometry period sine cosine tangent тригонометрия период синус косинус тангенс');
        if (/(log|ln)\(/.test(task)) names.push('logarithm логарифм');
        if (/exp\(|e\^/.test(task)) names.push('exponential growth decay экспонента показательная');
        if (f.q.includes('lim(')) names.push('limit предел');
        if (f.q.includes("f''") || f.q.includes('inflection')) names.push('curvature concavity inflection перегиб выпуклость');
        if (/jumps|atan\(1\//.test(f.q)) names.push('jump discontinuity one-sided limit скачок разрыв предел');
        if (/x\^(?:x|\(1\/x\)|ln)/.test(task)) names.push('logarithmic differentiation variable exponent логарифмическое дифференцирование переменная степень');
        if (/\b[a-z]\s*=.+:\s*\n/.test(f.q)) names.push('substitution change of variable замена переменной');
        if (/holes|poles|asymptote/.test(f.q)) names.push('asymptote hole pole асимптота полюс выколотая точка');
    }
    const differentiating = mode.id === 'derivative' || (mode.id === 'check' && (/^f\(/.test(task) || /dy\/dx/.test(f.q)));
    if (differentiating) {
        names.push('derivative differentiate differentiation calculus производная производные дифференцирование');
        if (f.tangent || task.includes('tangent(')) names.push('tangent slope касательная наклон касательной');
        if (/df\/d|∂f/.test(f.q)) names.push('partial частная производная');
        if (/u['′]/.test(f.q)) names.push('chain rule inner function цепное правило сложная функция');
    }
    if (mode.id === 'limit' || (mode.id === 'check' && /^lim\(/.test(task))) {
        names.push('limit limits calculus предел пределы');
        if (f.side || /left|right|[0-9][+-]\)/.test(f.q)) names.push('one sided left right слева справа односторонний');
        if (f.q.includes('lhopital(')) names.push('L’Hôpital lhopital Лопиталь Лопиталя');
        if (f.q.includes('~')) names.push('equivalents asymptotic эквивалентность эквивалентные');
    }
    const integrating = mode.id === 'integral' || (mode.id === 'check' && /^(?:int\(|∫)/.test(task));
    if (integrating) {
        names.push('integration antiderivative integral calculus интегрирование интегралы первообразная');
        if (/dv\s*=/.test(f.q)) names.push('integration by parts по частям');
        if (/\n\s*d[ut]\s*=/.test(f.q)) names.push('substitution замена переменной');
        if (f.a || /^int\([^,]+,\s*[a-z],|^∫\[/.test(task)) names.push('definite limits определённый интеграл пределы');
        if (/inf|lim\(|diverges/.test(f.q + ' ' + f.a + ' ' + f.b)) names.push('improper convergence несобственный сходимость');
    }
    const cubic =
        !integrating &&
        !differentiating &&
        ['equation', 'inequality', 'system', 'check'].includes(mode.id) &&
        (/\bx\^3|\dx\^3/.test(task) || /\nt\^3/.test(f.q)) &&
        !/\^[4-9]/.test(task);
    if (cubic) {
        names.push('cubic discriminant кубическое уравнение кубический дискриминант');
        if (/cbrt|cardano/i.test(f.q + tag)) names.push('cardano real cube roots формула кардано кубический корень');
        if (/cos|theta|triple angle/i.test(f.q + tag)) names.push('triple angle cosine тройной угол косинус');
    }
    if (mode.id === 'system' || (mode.id === 'check' && / and /.test(task) && /y/.test(task))) {
        if (/\^(?:x|y|\([^)]*[xy])/.test(task)) names.push('exponential system two substitutions показательная система две замены');
        if (/(?:log_|ln\(|lg\()/.test(task)) names.push('logarithmic system two substitutions логарифмическая система две замены');
    }
    if (mode.id === 'system' || (mode.id === 'check' && / and /.test(task) && /y/.test(task))) {
        const system = mode.id === 'system' ? f.q : task;
        if (/z/.test(system) && /y/.test(system) && /x/.test(system)) {
            names.push('three unknowns three variables triples 3x3 3×3 три неизвестных три переменные трех переменных с тремя неизвестными тройки');
            if (/x\^[45678].*y\^[45678].*z\^[45678]/.test(system))
                names.push('power sums newton identities recurrence суммы степеней формулы ньютона рекуррентная формула');
            if (/x\^2\+y\^2\+z\^2/.test(system) && /x\^4\+y\^4\+z\^4/.test(system))
                names.push('symmetric squares permutations sign choices симметрические квадраты сочетания знаков перестановки');
            if (/xy[+-]xz|x\(y\+z\)/.test(system)) names.push('pairwise products попарные произведения');
            if (/x\+y\+z/.test(system) && /xyz|z\^3|xy\+xz/.test(system))
                names.push('cubic roots permutations vieta viète viete newton symmetric теорема виета кубическое формулы ньютона перестановки');
            if (/\(x\s*[-+].*\)\^2/.test(system) && /x\^2/.test(system)) names.push('spheres intersection сферы пересечение сфер');
        }
        const higher = /x\^[34567].*y\^[34567]|\(x\s*[+-]\s*y\)\^[34]/.test(task);
        const quadratic = /\n\s*\d*t\^2/.test(f.q);
        if (higher) names.push('power sums polynomial system substitution степени многочлены система замена');
        if (quadratic || (higher && /xy\b|x\^2\*?y|x\^3\*?y\b|\(x[-+]|x\^2\+y\^2/.test(formula)))
            names.push('symmetric system sum product vieta viète viete симметрическая система теорема виета сумма произведение');
        if (quadratic && /\n\s*D=/.test(f.q)) names.push('discriminant дискриминант');
    }
    if (['equation', 'inequality', 'check'].includes(mode.id) && !task.includes(' and ')) {
        if ((/\^4/.test(task) && /\^3/.test(task)) || /\bx\s*[+-]\s*\d+\s*\/x/.test(task))
            names.push('reciprocal quartic substitution fourth degree возвратное уравнение четвертой степени обратная замена');
        if ((!cubic && /\n\s*(?:D|Δ)\s*[=<>/]/.test(f.q)) || (/\^2/.test(task) && !/\^[3456789]|sin|cos|log/.test(task)))
            names.push('quadratic discriminant delta quadratic formula квадратное дискриминант формула корней');
        if (/[a-z](?:_[12]|[₁₂])/.test(f.q)) names.push('indexed roots named roots индексы корней корни с индексами');
        if (/viète/i.test(tag) || /\n\s*(?:S|P|[a-z]_1\s*[*+]?x_2)\s*=/.test(f.q)) names.push('vieta viete viète теорема виета');
    }
    if (/log_(?:x|\([^)]*x)/.test(task))
        names.push('variable base logarithm rationalization change of base domain логарифм переменное основание рационализация переход к основанию одз');
    if (/(?:\bx|\([^)]*x[^)]*\))\^(?:x|log_|\([^)]*x)/.test(task))
        names.push('variable exponent power base one показатель переменное основание степень единица');
    if (formula.includes('sqrt')) names.push('root roots radical корень корни корня квадратный');
    if (/sqrt\([^)]*a(?![a-wyz])/.test(formula.split(';')[0]) && (mode.id === 'parameter' || (mode.id === 'check' && formula.includes(';n'))))
        names.push('parameter inside square root under the radical параметр под корнем подкоренное выражение');
    if (formula.includes('abs(')) names.push('absolute value модуль модули модуля');
    if (mode.id === 'check' && /;n(?:\([a-z]\))?[=>]/.test(formula)) {
        names.push('parameter root count параметр число корней');
        if (formula.split(';')[0].split('sqrt(').length > 2)
            names.push('two square roots sum difference double squaring два корня два радикала сумма разность дважды в квадрат');
        if (formula.split(';')[0].includes('sqrt(')) names.push('square root radical domain sign squaring иррациональное корень одз знак возведение в квадрат');
        if (/[fg]'\(/.test(formula) || /\b(?:max|min)\(/.test(formula))
            names.push('graph derivative extrema tangency graphical method график графический метод производная экстремум касание пересечения');
        else if (/d[<>=]/.test(formula)) names.push('discriminant дискриминант');
    }
    const review = mode.id === 'check' ? (example.review ?? 'correct') : null;
    if (review === 'incorrect') names.push('mistake error ошибка ошибки');
    if (review === 'conditional') names.push('candidate pending проверка кандидатов');
    return { index, formula, review, terms: normal(names.join(' ')) };
}

const library = MODES.map((mode) => ({ id: mode.id, entries: EXAMPLES[mode.id].map((example, i) => indexEntry(mode, example, i)) }));

// Without a query show the active section. A search covers all sections
// unless a student-work filter is selected. Keep original indices for clicks.
export function searchExamples(active, query = '', review = '') {
    const q = normal(query);
    // Math fragments should match as a whole regardless of spacing.
    const formula = math(q);
    const words = /[+*=<>^]/.test(q) && !/[а-я]|[a-z]{5,}/.test(formula) ? [formula] : q.split(' ');
    const matches = (entry) => {
        if (review && entry.review !== review) return false;
        if (!q) return true;
        return words.every((word) => entry.terms.includes(word) || entry.formula.includes(word));
    };
    return library
        .filter((group) => group.id === active || q)
        .map((group) => ({ id: group.id, indices: group.entries.filter(matches).map((e) => e.index) }))
        .filter((group) => group.indices.length)
        .sort((a, b) => Number(b.id === active) - Number(a.id === active));
}
