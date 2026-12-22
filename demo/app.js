// The demo page: the form for each mode, examples, the worker that solves, and the solution drawn with KaTeX.
import katex from 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.mjs';
import { MODES, MODE } from './modes.js';
import { exampleName, REVIEWS, searchExamples } from './catalog.js';
import { EXAMPLES } from './examples.js';
import { indentLines, lineBreak } from './indent.js';
import { TOPICS } from './practice.js';
import { showLevels } from './graph.js';
import { engineClient } from './engine.js';
import { tabsRu, labelsRu, methodsRu } from './labels.js';

const $ = (sel) => document.querySelector(sel);
const TIMEOUT_MS = 8000;

const state = {
    mode: 'equation',
    lang: 'en',
    topic: '',
    review: '',
    fields: {}, // mode → the values typed in it, kept when switching tabs
};

// ---------------------------------------------------------------- maths on the page

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const tex = (s, displayMode) => katex.renderToString(s, { displayMode, throwOnError: false, strict: false, output: 'html' });
// Keep each coordinate pair or numbered root intact, but let the list wrap
// at its wide separators. Never split a single equation or a cases environment.
function displayMath(s) {
    const items = s.split(/(?<=[,;])\\quad /);
    const tuples = items.every((item) => /^\\left\(.*\\right\)[,;]?$/.test(item));
    const roots = items.every((item) => /^[a-zA-Z]_\{\d+\} = /.test(item));
    if (items.length < 2 || !(tuples || roots)) return tex(s, true);
    return '<div class="formula-list">' + items.map((item) => tex(item, true)).join('') + '</div>';
}
// "text with $inline$ maths": the odd pieces are TeX
const inline = (s) =>
    String(s ?? '')
        .split(/\$([^$]+)\$/)
        .map((p, i) => (i % 2 ? tex(p, false) : escape(p)))
        .join('');

// ---------------------------------------------------------------- the worker

const ask = engineClient({ taskMs: TIMEOUT_MS });

function failureMessage(res) {
    if (res.unavailable)
        return bilingual(
            'The maths engine could not load. Your input is still here.',
            'Не удалось загрузить вычислительный модуль. Ваша запись осталась в редакторе.',
        );
    return bilingual(
        `The calculation took more than ${TIMEOUT_MS / 1000} seconds and was stopped.`,
        `Вычисление заняло больше ${TIMEOUT_MS / 1000} секунд и было остановлено.`,
    );
}

// ---------------------------------------------------------------- the form

const mode = () => MODE[state.mode];
const values = () => (state.fields[state.mode] ??= {});

const checking = () => state.mode === 'check';
const bilingual = (en, ru) => (state.lang === 'ru' ? ru : en);

const labelText = (label) => bilingual(label, labelsRu[label] ?? label);

function renderTabs() {
    $('#tabs').innerHTML = MODES.map(
        (m) =>
            `<button type="button" role="tab" data-mode="${m.id}" aria-selected="${m.id === state.mode}">${escape(bilingual(m.label, tabsRu[m.id]))}</button>`,
    ).join('');
}

function fieldHtml(fd, v) {
    const id = `f-${fd.key}`;
    const val = v[fd.key] ?? '';
    if (fd.type === 'check')
        return `<label class="field check" data-key="${fd.key}"><input type="checkbox" id="${id}" name="${fd.key}" ${val ? 'checked' : ''}> ${escape(labelText(fd.label))}</label>`;
    if (fd.type === 'select') {
        const opts = fd.options
            .map(([k, label]) => `<option value="${escape(k)}" ${String(val) === k ? 'selected' : ''}>${escape(labelText(label))}</option>`)
            .join('');
        return `<label class="field select" data-key="${fd.key}"><span>${escape(labelText(fd.label))}</span><select id="${id}" name="${fd.key}">${opts}</select></label>`;
    }
    const placeholder = escape(labelText((fd.main && mode().hint?.(v)) || fd.placeholder || ''));
    // HTML consumes a newline immediately after the opening textarea tag.
    const rows = checking() ? Math.min(14, Math.max(fd.lines, val.split('\n').length)) : fd.lines;
    const input = fd.lines
        ? `<textarea id="${id}" name="${fd.key}" rows="${rows}" placeholder="${placeholder}">\n${escape(val)}</textarea>`
        : `<input id="${id}" name="${fd.key}" value="${escape(val)}" placeholder="${placeholder}" autocapitalize="off" autocorrect="off">`;
    return `<label class="field ${fd.main ? 'main' : fd.size || ''}" data-key="${fd.key}"><span>${escape(labelText(fd.label))}</span>${input}</label>`;
}

function renderForm() {
    const m = mode();
    const v = values();
    const indent = checking()
        ? '<div class="indent-tools"><button type="button" class="ghost" data-shift="left"></button><button type="button" class="ghost" data-shift="right"></button></div>'
        : '';
    $('#form').innerHTML = m.fields.map((fd) => fieldHtml(fd, v)).join('') + indent + '<div class="field-error" id="field-error" hidden></div>';
    syncVisibility();
    $('#note').hidden = !m.note;
    $('#random').hidden = !m.families;
    $('.examples').open = !checking() || !window.matchMedia('(max-width: 979px)').matches;
    renderExamples();
    updateLabels();
}

function updateLabels() {
    document.documentElement.lang = state.lang;
    document.title = bilingual('stepcas: a CAS that shows its work', 'stepcas — пошаговая математика');
    $('#course-label').textContent = bilingual(
        'stepcas powers the course «Математика — царица наук» on',
        'stepcas используется в курсе «Математика — царица наук» на',
    );
    $('#privacy-note').textContent = bilingual('The calculations run in your browser.', 'Все вычисления выполняются в браузере.');
    $('.foot a[href*=github]').textContent = bilingual('Source on GitHub', 'Исходный код на GitHub');
    $('.tagline').textContent = bilingual('a CAS that shows its work', 'пошаговая математика');
    $('.intro p').textContent = bilingual(
        'Get a worked solution or check your own steps. Choose a topic to practise in Check steps. All calculations run in your browser.',
        'Откройте готовое решение или проверьте свои шаги. Для тренировки выберите тему во вкладке «Проверка шагов». Все вычисления идут в браузере.',
    );
    $('.top nav a').textContent = bilingual('Docs', 'Справка');
    $('.install .copy').textContent = bilingual('Copy', 'Копировать');
    $('.ask').setAttribute('aria-label', bilingual('Task', 'Задача'));
    $('.lang').setAttribute('aria-label', bilingual('Language', 'Язык'));
    $('#output').setAttribute('aria-label', bilingual('Solution', 'Решение'));
    $('#random').textContent = checking() ? bilingual('New problem', 'Дать задачу') : bilingual('Random task', 'Случайная задача');
    $('.solve').textContent = checking() ? bilingual('Check steps', 'Проверить шаги') : bilingual('Solve', 'Решить');
    $('.out-head h2').textContent = checking() ? bilingual('Feedback', 'Проверка') : bilingual('Solution', 'Решение');
    $('.examples h2').textContent = bilingual('Examples', 'Примеры');
    $('.read-label').textContent = bilingual('Read as', 'Запись');
    $('#note').textContent = labelText(mode().note ?? '');
    $('#practice-topic').hidden = !checking();
    if (!checking()) return;
    // Changing language in the checker preserves the textarea and its selection.
    $('.field.main span').textContent = labelText(mode().fields[0].label);
    $('#practice-topic span').textContent = bilingual('Next problem', 'Следующая задача');
    const select = $('#topic');
    select.replaceChildren(new Option(bilingual('All topics', 'Все темы'), ''), ...TOPICS.map((t) => new Option(t[state.lang], t.id)));
    select.value = state.topic;
    $('[data-shift="left"]').textContent = bilingual('← Outdent', '← Уменьшить отступ');
    $('[data-shift="right"]').textContent = bilingual('Indent →', 'Увеличить отступ →');
    $('#f-q').setAttribute(
        'aria-description',
        bilingual(
            'Tab to indent, Shift+Tab to outdent, Escape then Tab to leave the editor.',
            'Tab увеличивает отступ, Shift+Tab уменьшает. Чтобы выйти из редактора, нажмите Escape, затем Tab.',
        ),
    );
}

// fields shown only for some choices (b for Ax = b), and the hint of the chosen operation
function syncVisibility() {
    const m = mode();
    const v = values();
    for (const fd of m.fields) {
        const el = $(`#form [data-key="${fd.key}"]`);
        if (el && fd.when) el.hidden = !fd.when(v);
    }
    const main = m.fields.find((fd) => fd.main);
    const input = $(`#f-${main.key}`);
    if (input) input.placeholder = (m.hint?.(v) ?? main.placeholder ?? '').replace(/^[^:]*:\s*/, '');
}

function readForm() {
    const v = {};
    for (const fd of mode().fields) {
        const el = $(`#f-${fd.key}`);
        if (!el) continue;
        if (fd.type === 'check') {
            if (el.checked) v[fd.key] = true;
        } else if (el.value !== '') v[fd.key] = el.value;
    }
    state.fields[state.mode] = v;
    return v;
}

function fill(fields) {
    state.fields[state.mode] = { ...fields };
    renderForm();
}

// ---------------------------------------------------------------- examples

const studyTerms = {
    study: 'исследовать',
    period: 'период',
    jumps: 'скачки',
    increasing: 'возрастает',
    decreasing: 'убывает',
    constant: 'постоянна',
    inflections: 'перегиб',
    poles: 'полюсы',
    holes: 'выколотые точки',
    stationary: 'стационарные точки',
    zeros: 'нули',
    asymptote: 'асимптота',
};
function exampleFields(f, id = state.mode) {
    if (id === 'check' && state.lang === 'ru')
        return {
            ...f,
            q: f.q
                .replace(
                    /^(\s*)(study|period|jumps|increasing|decreasing|constant|inflections|poles|holes|stationary|zeros|asymptote)(?=\s*[:=(])/gm,
                    (_, space, key) => space + studyTerms[key],
                )
                .replaceAll('=DNE', '=не существует')
                .replaceAll(' or ', ' или ')
                .replaceAll(' and ', ' и ')
                .replaceAll('let ', 'пусть ')
                .replaceAll('tangent(', 'касательная(')
                .replaceAll('does not exist', 'не существует')
                .replaceAll('left', 'слева')
                .replaceAll('right', 'справа')
                .replaceAll('lhopital(', 'лопиталь(')
                .replaceAll('diverges', 'расходится')
                .replace(/^([ \t]*)Domain:/gim, '$1ОДЗ:'),
        };
    if (id === 'check')
        return {
            ...f,
            q: f.q
                .replaceAll('не существует', 'does not exist')
                .replaceAll('слева', 'left')
                .replaceAll('справа', 'right')
                .replaceAll('лопиталь(', 'lhopital(')
                .replaceAll('расходится', 'diverges')
                .replaceAll('касательная(', 'tangent(')
                .replace(/^([ \t]*)ОДЗ[:：]/gim, '$1Domain:'),
        };
    return { ...f };
}

function exampleSuffix(m, f) {
    const parts = [];
    for (const fd of m.fields) {
        const val = f[fd.key];
        if (fd.main || val == null || val === '' || fd.key === 'v') continue;
        if (fd.type === 'check') parts.push(labelText(fd.label).toLowerCase());
        else if (fd.type === 'select') {
            if (fd.key === 'op' && m.id !== 'matrices' && m.id !== 'numbers' && m.id !== 'algebra') continue;
            parts.push(labelText(fd.options.find(([k]) => k === String(val))?.[1] ?? val));
        } else parts.push(`${labelText(fd.label).toLowerCase()} ${val}`);
    }
    return parts.join(' · ');
}

function exampleButton(id, i) {
    const ex = EXAMPLES[id][i];
    const name = exampleName(id, ex, state.lang);
    const source = String(ex.f.q);
    const q = id === 'check' ? exampleFields(ex.f, id).q.split('\n')[0] : source.replace(/\n/g, '; ');
    const suffix = exampleSuffix(MODE[id], ex.f);
    const tag = suffix.toLowerCase().includes(name.toLowerCase()) ? '' : name;
    return `<button type="button" class="chip" data-source="${id}" data-example="${i}"><span class="chip-q">${escape(q)}</span>${suffix ? `<span class="chip-x">${escape(suffix)}</span>` : ''}${tag ? `<span class="chip-tag">${escape(tag)}</span>` : ''}</button>`;
}

function renderMatches() {
    const query = $('#example-query').value;
    const groups = searchExamples(state.mode, query, state.review);
    const count = groups.reduce((n, g) => n + g.indices.length, 0);
    $('#example-count').textContent = bilingual(`${count} found`, `Найдено ${count}`);
    const empty = $('#example-empty');
    empty.hidden = count > 0;
    empty.textContent = bilingual('No matches. Try a shorter query or clear the filter.', 'Совпадений нет. Сократите запрос или снимите фильтр.');
    $('#examples').innerHTML = groups
        .map(({ id, indices }) => {
            const title = query.trim() && !state.review ? `<h3>${escape(bilingual(MODE[id].label, tabsRu[id]))}</h3>` : '';
            return title + `<div class="chips">${indices.map((i) => exampleButton(id, i)).join('')}</div>`;
        })
        .join('');
}

function renderExamples() {
    const search = $('#example-query');
    const placeholder = state.review ? bilingual('Search student work', 'Поиск по решениям') : bilingual('Topic or formula', 'Тема или формула');
    search.placeholder = placeholder;
    search.setAttribute(
        'aria-label',
        state.review ? placeholder : bilingual('Search all examples by topic or formula', 'Искать во всех примерах по теме или формуле'),
    );
    const group = $('#example-filter');
    group.hidden = !checking();
    group.setAttribute('aria-label', bilingual('Filter by verdict', 'Отбор по результату проверки'));
    group.innerHTML = checking()
        ? REVIEWS.map(
              (r) =>
                  `<button type="button" data-review="${r.id}" aria-pressed="${state.review === r.id}" aria-controls="examples">${escape(r[state.lang])}</button>`,
          ).join('')
        : '';
    renderMatches();
}

// ---------------------------------------------------------------- solving

let latest = 0;
let debounce = null;

function status(text) {
    $('#status').textContent = text ?? '';
}

async function solve({ scroll = false } = {}) {
    clearTimeout(debounce);
    const fields = readForm();
    const main = mode().fields.find((fd) => fd.main);
    saveHash();
    const ticket = ++latest;
    status('');
    if (!fields[main.key]?.trim()) {
        $('#field-error').hidden = true;
        $('#result').innerHTML = checking()
            ? ''
            : `<p class="muted">${bilingual('Type a task or pick an example.', 'Введите задачу или выберите пример.')}</p>`;
        $('#read').hidden = true;
        return;
    }
    const slow = setTimeout(() => ticket === latest && status(bilingual('Solving…', 'Решаем…')), 150);
    const res = await ask({ type: 'solve', mode: state.mode, fields, lang: state.lang });
    clearTimeout(slow);
    if (ticket !== latest) return;
    status('');
    renderResult(res, fields);
    if (scroll && window.matchMedia('(max-width: 979px)').matches) $('#output').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function later() {
    clearTimeout(debounce);
    debounce = setTimeout(() => solve(), 600);
}

function stepsHtml(steps) {
    return `<ol class="steps">${steps
        .map(
            (
                s,
            ) => `<li class="${s.final ? 'final' : s.verdict || ''}"${s.line ? ` data-line="${s.line}" style="--depth:${Math.min(s.depth ?? 0, 4)}"` : ''}${s.header ? ' data-header' : ''}>
                <div class="step-title">${inline(s.title)}${!s.verdict && s.rule && s.rule !== 'answer' ? `<span class="rule">${escape(s.rule)}</span>` : ''}</div>
                ${s.tex ? `<div class="step-tex">${displayMath(s.tex)}</div>` : ''}
                ${s.text ? `<p class="step-text">${inline(s.text)}</p>` : ''}
                ${s.sub ? `<details class="sub"><summary>${bilingual(s.sub.length === 1 ? 'Detail' : `${s.sub.length} details`, `Подробнее (${s.sub.length})`)}</summary>${stepsHtml(s.sub)}</details>` : ''}
            </li>`,
        )
        .join('')}</ol>`;
}

// Solving is opt-in. A disclosure uses only the original problem and leaves the draft in place.
function workedExample(target) {
    const details = $('#worked');
    if (!details) return;
    details.addEventListener('toggle', async () => {
        if (!details.open || details.dataset.requested) return;
        details.dataset.requested = 'yes';
        const panel = details.querySelector('div');
        panel.textContent = bilingual('Solving…', 'Решаем…');
        const res = await ask({ type: 'solve', ...target, lang: state.lang });
        const { view } = res;
        if (!details.isConnected) return;
        if (view?.ok) {
            panel.innerHTML = stepsHtml(view.steps);
            showLevels(panel, view.plot, bilingual, tex);
        } else {
            panel.textContent = view?.reason ?? failureMessage(res);
            delete details.dataset.requested;
        }
    });
}

function practiceLink(problem) {
    if (!problem) return '';
    // A new tab keeps a previous attempt in the checker intact.
    const hash = new URLSearchParams({ m: 'check', q: problem + '\n', lang: state.lang });
    return `<a class="practice-link" target="_blank" rel="noopener" href="#${escape(hash)}">${bilingual('Try this problem in Check steps', 'Попробовать в проверке шагов')} ↗</a>`;
}

function renderResult(res, fields) {
    const out = $('#result');
    const read = $('#read');
    if (res.timeout || res.unavailable) {
        read.hidden = true;
        out.innerHTML = `<div class="card bad" role="alert"><p>${escape(failureMessage(res))}</p>
            <button class="ghost" type="submit" form="form">${bilingual('Try again', 'Повторить')}</button></div>`;
        return;
    }
    const v = res.view;
    read.hidden = !v.read;
    if (v.read) $('#read-tex').innerHTML = tex(`\\displaystyle ${v.read}`, false);
    markError(v, fields);

    if (checking()) {
        const start = v.kind === 'start';
        const tone = start ? '' : v.kind === 'correct' ? 'answer' : ['conditional', 'unsupported'].includes(v.kind) || !v.firstIssueLine ? 'warn' : 'bad';
        const line = v.firstIssueLine;
        const edit = bilingual(`Go to line ${line}`, `К строке ${line}`);
        const title = start
            ? bilingual('Write your first step on a new line.', 'Запишите первый шаг с новой строки.')
            : v.ok
              ? v.answerText
              : line
                ? v.steps.find((s) => s.line === line)?.title
                : v.reason;
        out.innerHTML = `<div class="card ${tone} review" role="status"><strong>${escape(title ?? v.reason)}</strong>
            ${line ? `<button type="button" class="ghost" data-edit="${line}">${escape(edit)}</button>` : ''}
            ${v.hint ? `<details class="sub hint"><summary>${bilingual('Hint', 'Подсказка')}</summary><p>${inline(v.hint)}</p></details>` : ''}
            ${v.worked ? `<details id="worked" class="sub"><summary>${bilingual('Show worked solution', 'Показать решение')}</summary><div aria-live="polite"></div></details>` : ''}
            ${v.kind === 'incorrect' ? `<p class="muted small">${bilingual('Check the highlighted step in its case.', 'Проверьте выделенный шаг с учётом условий.')}</p>` : ''}
        </div>${v.steps.length ? stepsHtml(v.steps) : ''}`;
        workedExample(v.worked);
        return;
    }

    if (!v.ok) {
        // a parse error points into the input; anything else is a task the engine cannot solve
        const unsupported = v.kind === 'unsupported' && v.pos == null;
        out.innerHTML = `<div class="card ${unsupported ? 'warn' : 'bad'}">
            <div class="card-label">${unsupported ? bilingual('No answer', 'Нет ответа') : bilingual('Can’t read this', 'Ошибка ввода')}</div>
            <p>${inline(v.reason)}</p>
            ${unsupported ? `<p class="muted small">${bilingual('Try another form of the task.', 'Попробуйте другую запись задачи.')}</p>` : ''}
        </div>${v.steps.length ? stepsHtml(v.steps) : ''}`;
        return;
    }
    const meta = [
        v.method && `<span class="chip-meta">${escape(bilingual(v.method, methodsRu[v.method] ?? labelsRu[v.method] ?? v.method))}</span>`,
        `<span class="ms">${v.ms < 1 ? '<1' : Math.round(v.ms)} ${bilingual('ms', 'мс')}</span>`,
    ]
        .filter(Boolean)
        .join('');
    out.innerHTML = `<div class="card answer">
            <div class="card-label">${bilingual('Answer', 'Ответ')} ${meta}</div>
            <div class="answer-tex">${v.answerTex ? displayMath(v.answerTex) : escape(v.answerText ?? '')}</div>
            ${v.extras.map((x) => `<div class="extra"><span>${escape(x.label)}</span>${tex(x.tex, false)}</div>`).join('')}
            ${v.answerText ? `<div class="plain${v.kind === 'study' ? ' study-copy' : ''}"><code>${escape(v.answerText)}</code><button type="button" class="copy small" data-text="${escape(v.answerText)}">${bilingual('Copy', 'Копировать')}</button></div>` : ''}
            ${practiceLink(v.practice)}
        </div>
        ${stepsHtml(v.steps)}`;
    showLevels(out, v.plot, bilingual, tex);
}

// underline where the engine stopped reading
function markError(v, fields) {
    const box = $('#field-error');
    if (!box) return;
    const main = mode().fields.find((fd) => fd.main);
    const text = fields[main.key] ?? '';
    if (v.ok || v.pos == null || v.pos > text.length) {
        box.hidden = true;
        return;
    }
    const end = Math.min(text.length, v.pos + Math.max(1, v.len ?? 1));
    const at =
        v.pos >= text.length
            ? `${escape(text)}<mark class="caret"> </mark>`
            : `${escape(text.slice(0, v.pos))}<mark>${escape(text.slice(v.pos, end))}</mark>${escape(text.slice(end))}`;
    box.innerHTML = `<code>${at}</code>`;
    box.hidden = false;
}

// ---------------------------------------------------------------- the address keeps the task, so it can be shared

function saveHash() {
    const p = new URLSearchParams({ m: state.mode });
    for (const [k, val] of Object.entries(values())) p.set(k, val === true ? '1' : val);
    if (state.lang !== 'en') p.set('lang', state.lang);
    if (checking() && state.topic) p.set('topic', state.topic);
    history.replaceState(null, '', `#${p}`);
}

function loadHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const m = p.get('m');
    if (p.get('lang') === 'ru') state.lang = 'ru';
    if (!MODE[m]) return false;
    state.mode = m;
    state.topic = TOPICS.find((t) => t.id === p.get('topic'))?.id ?? '';
    const f = {};
    for (const fd of MODE[m].fields) if (p.has(fd.key)) f[fd.key] = fd.type === 'check' ? true : p.get(fd.key);
    state.fields[m] = f;
    return true;
}

// ---------------------------------------------------------------- wiring

function switchMode(id) {
    readForm();
    state.review = '';
    $('#example-query').value = '';
    state.mode = id;
    if (!state.fields[id]) state.fields[id] = exampleFields(EXAMPLES[id][0].f);
    renderTabs();
    renderForm();
    solve();
}

function setLang(lang) {
    state.lang = lang;
    renderTabs();
    if (checking()) {
        updateLabels();
        renderExamples();
    } else {
        readForm();
        renderForm();
    }
    for (const b of document.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    solve();
}

async function copy(text, button) {
    try {
        await navigator.clipboard.writeText(text);
        const was = button.textContent;
        button.textContent = bilingual('Copied', 'Скопировано');
        setTimeout(() => (button.textContent = was), 1200);
    } catch {}
}

function shiftLines(input, outdent) {
    const edit = indentLines(input.value, input.selectionStart, input.selectionEnd, outdent);
    input.setRangeText(edit.replacement, edit.a, edit.b, 'end');
    input.focus({ preventScroll: true });
    input.setSelectionRange(edit.left, edit.right);
    later();
}

function autoIndent(event) {
    const input = event.target;
    const insert = lineBreak(input.value, input.selectionStart);
    if (insert === '\n' || !event.cancelable) return;
    event.preventDefault();
    input.setRangeText(insert, input.selectionStart, input.selectionEnd, 'end');
    input.scrollTop = Math.max(
        input.scrollTop,
        (input.value.slice(0, input.selectionStart).split('\n').length + 1) * parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight,
    );
    later();
}

function wire() {
    $('#tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-mode]');
        if (b && b.dataset.mode !== state.mode) switchMode(b.dataset.mode);
    });
    $('#form').addEventListener('submit', (e) => {
        e.preventDefault();
        solve({ scroll: true });
    });
    $('#form').addEventListener('input', (e) => {
        if (e.target.matches('select, input[type=checkbox]')) return;
        later();
    });
    $('#form').addEventListener('change', (e) => {
        if (!e.target.matches('select, input[type=checkbox]')) return;
        readForm();
        syncVisibility();
        solve();
    });
    $('#form').addEventListener('click', (e) => {
        const button = e.target.closest('[data-shift]');
        if (button && checking()) shiftLines($('#f-q'), button.dataset.shift === 'left');
    });
    $('#form').addEventListener('beforeinput', (e) => {
        if (checking() && e.target.id === 'f-q' && !e.isComposing && ['insertLineBreak', 'insertParagraph'].includes(e.inputType)) autoIndent(e);
    });
    $('#form').addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            solve({ scroll: true });
            return;
        }
        if (!checking() || e.target.id !== 'f-q' || e.altKey || e.metaKey || e.ctrlKey) return;
        // Escape followed by Tab leaves the editor. A plain Shift+Tab at the left edge also leaves.
        const leave = e.target.dataset.leave === 'true';
        e.target.dataset.leave = String(e.key === 'Escape');
        if (e.key === 'Tab' && !leave) {
            const input = e.target;
            const line = input.value.slice(0, input.selectionStart).split('\n').at(-1);
            if (e.shiftKey && input.selectionStart === input.selectionEnd && !/^[ \t]/.test(line)) return;
            e.preventDefault();
            shiftLines(input, e.shiftKey);
        }
    });
    $('#result').addEventListener('click', (e) => {
        const edit = e.target.closest('[data-edit]');
        if (!edit || !checking()) return;
        const input = $('#f-q');
        const lines = input.value.split('\n');
        const index = Number(edit.dataset.edit) - 1;
        if (index >= lines.length) return;
        const start = lines.slice(0, index).reduce((n, s) => n + s.length + 1, 0);
        input.focus();
        input.setSelectionRange(start, start + lines[index].length);
        input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    $('#example-query').addEventListener('input', renderMatches);
    $('#example-filter').addEventListener('click', (e) => {
        const b = e.target.closest('[data-review]');
        if (!b) return;
        state.review = b.dataset.review;
        renderExamples();
        $('#example-filter [aria-pressed=true]').focus({ preventScroll: true });
    });
    $('#examples').addEventListener('click', (e) => {
        const b = e.target.closest('[data-example]');
        if (!b) return;
        if (b.dataset.source !== state.mode) {
            readForm();
            state.mode = b.dataset.source;
            state.review = '';
            renderTabs();
        }
        fill(exampleFields(EXAMPLES[state.mode][Number(b.dataset.example)].f));
        solve({ scroll: true });
    });
    window.matchMedia('(max-width: 979px)').addEventListener('change', ({ matches }) => {
        if (checking()) $('.examples').open = !matches;
    });
    $('#topic').addEventListener('change', () => {
        state.topic = $('#topic').value;
        readForm();
        saveHash();
    });
    $('#random').addEventListener('click', async () => {
        const mode = state.mode;
        const topic = state.topic;
        const submitted = $('#f-q').value;
        const res = await ask({ type: 'random', mode, topic, lang: state.lang, seed: Math.floor(Math.random() * 1e9) });
        if (mode !== state.mode || topic !== state.topic || submitted !== $('#f-q').value) return;
        if (!res.task) return status(failureMessage(res));
        if (checking()) {
            fill(exampleFields({ q: res.task.fields.q + '\n' }));
            solve();
            const input = $('#f-q');
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
            return;
        }
        fill(res.task.fields);
        solve({ scroll: true });
        status(res.task.prompt);
    });
    document.querySelector('.lang').addEventListener('click', (e) => {
        const b = e.target.closest('[data-lang]');
        if (b && b.dataset.lang !== state.lang) setLang(b.dataset.lang);
    });
    document.addEventListener('click', (e) => {
        const b = e.target.closest('.copy');
        if (!b) return;
        copy(b.dataset.text ?? document.querySelector(b.dataset.copy)?.textContent ?? '', b);
    });
}

function main() {
    if (!loadHash()) state.fields.equation = { ...EXAMPLES.equation[0].f };
    for (const b of document.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang));
    renderTabs();
    renderForm();
    wire();
    solve();
}

main();
