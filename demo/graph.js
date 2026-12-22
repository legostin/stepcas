// Only the prepared drawing crosses the worker boundary. The UI selects
// exact levels already classified by the solver and never re-solves the task.
export function showLevels(host, plot, bilingual, tex) {
    if (!plot) return;
    const { study, period, x, a, xmin, xmax, ymin, ymax, states, curves, holes, start } = plot;
    const ordinate = ['y', 'z', 'u'].find((letter) => letter !== x && letter !== a);
    const w = 460,
        h = 254,
        left = 16,
        right = w - 16,
        top = 14,
        bottom = h - 14;
    const px = (u) => +(left + ((u - xmin) * (right - left)) / (xmax - xmin)).toFixed(2);
    const py = (v) => +(bottom - ((v - ymin) * (bottom - top)) / (ymax - ymin)).toFixed(2);
    const path = (curve) => curve.map(([u, v], i) => (i ? 'L' : 'M') + px(u) + ' ' + py(v)).join('');
    const figure = document.createElement('figure');
    figure.className = 'level-plot';
    const line = (y, cls) => '<path class="' + cls + '" d="M' + left + ' ' + py(y) + 'H' + right + '"/>';
    const vertical = xmin < 0 && xmax > 0;
    const horizontal = ymin < 0 && ymax > 0;
    const grid = states
        .filter((s, i) => i % 2 && s.value !== 0)
        .map((s) => line(s.value, 'level-guide'))
        .join('');
    const title = period
        ? bilingual('Explore one period', 'Исследуйте один период')
        : study
          ? bilingual('Explore the range', 'Исследуйте область значений')
          : bilingual('Move the horizontal line', 'Двигайте горизонтальную прямую');
    figure.innerHTML = `
      <figcaption><span class="level-value"></span><strong class="level-count"></strong></figcaption>
      <svg viewBox="0 0 ${w} ${h}" role="img">
        <g class="level-axes">
          ${grid}
          ${horizontal ? line(0, 'level-axis') : ''}
          ${vertical ? '<path d="M' + px(0) + ' ' + top + 'V' + bottom + '"/>' : ''}
        </g>
        <g class="level-lines">${curves.map((c) => '<path d="' + path(c) + '"/>').join('')}</g>
        <g class="level-overlay"></g>
        <text class="level-x" x="${right - 1}" y="${horizontal ? py(0) - 8 : bottom - 5}" text-anchor="end"></text>
        <text class="level-y" x="${vertical ? px(0) + 8 : left + 3}" y="${top + 11}">${ordinate}</text>
      </svg>
      <label class="level-slider"><span>${title}</span>
        <input type="range" min="0" max="${states.length - 1}" step="1" value="${start}" />
      </label>
      <div class="level-choices"></div>
      <p class="level-note" aria-live="polite"></p>`;
    figure.querySelector('.level-x').textContent = x;
    const slider = figure.querySelector('input');
    const overlay = figure.querySelector('.level-overlay');
    const choices = figure.querySelector('.level-choices');
    const buttons = states.map((s, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = tex(s.tex, false);
        button.setAttribute('aria-label', a + ' = ' + s.label);
        button.addEventListener('click', () => select(i));
        choices.append(button);
        return button;
    });
    function select(index) {
        const state = states[index];
        const { dots, count, segments, value } = state;
        const n = count === Infinity ? '∞' : count;
        const y = py(value);
        slider.value = String(index);
        slider.setAttribute('aria-valuetext', a + ' = ' + state.label + ', N = ' + n);
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
        figure.querySelector('.level-value').innerHTML = tex(ordinate + ' = ' + a + ' = ' + state.tex, false);
        figure.querySelector('.level-count').textContent = 'N = ' + n;
        figure.dataset.count = n;
        figure.querySelector('svg').setAttribute('aria-label', bilingual('Intersections for ', 'Пересечения при ') + slider.getAttribute('aria-valuetext'));
        overlay.innerHTML =
            line(value, 'level-current') +
            segments.map((i) => '<path class="level-flat" d="' + path(curves[i]) + '"/>').join('') +
            holes.map((p) => '<circle class="level-hole" cx="' + px(p.x) + '" cy="' + py(p.y) + '" r="5.5"/>').join('') +
            dots
                .map((d) =>
                    d.fixed
                        ? '<path class="level-fixed" d="M' + px(d.x) + ' ' + (y - 7) + 'l7 7 -7 7 -7 -7Z"/>'
                        : '<circle class="level-root" cx="' + px(d.x) + '" cy="' + y + '" r="6"/>',
                )
                .join('');
        const notes = [];
        const positions = (items) => items.map((p) => x + ' = ' + p.label).join(', ');
        const turning = dots.filter((d) => d.extremum);
        const fixed = dots.filter((d) => d.fixed);
        if (segments.length) notes.push(bilingual('A whole interval lies on this line.', 'Целый участок графика совпадает с прямой.'));
        else if (turning.length) {
            const at = positions(turning);
            notes.push(
                turning.length === 1
                    ? bilingual('The turning point at ' + at + ' counts once.', 'Точка экстремума при ' + at + ' даёт один корень.')
                    : bilingual('The turning points at ' + at + ' are distinct roots.', 'Точки экстремума при ' + at + ' дают разные корни.'),
            );
        }
        if (period)
            notes.push(
                bilingual(
                    'Count intersections on 0 ≤ ' + x + ' < ' + period + '. The right end belongs to the next period.',
                    'Считаем пересечения при 0 ≤ ' + x + ' < ' + period + '. Правый конец относится к следующему периоду.',
                ),
            );
        const gaps = holes.filter((h) => !h.jump);
        const jumps = holes.filter((h, i) => h.jump && holes.findIndex((p) => p.x === h.x) === i);
        if (jumps.length)
            notes.push(
                bilingual(
                    'The two open circles at ' + positions(jumps) + ' show different one-sided limits.',
                    'Два пустых кружка при ' + positions(jumps) + ' показывают разные односторонние пределы.',
                ),
            );
        if (!period && gaps.length && (!fixed.length || gaps.some((h) => h.y !== value || !fixed.some((d) => d.x === h.x))))
            notes.push(
                bilingual('An open circle marks a hole at ' + positions(gaps) + '.', 'Пустой кружок отмечает выколотую точку при ' + positions(gaps) + '.'),
            );
        if (fixed.length)
            notes.push(
                bilingual(
                    'A diamond marks a root at every level (' + positions(fixed) + ').',
                    'Ромб отмечает общий корень для всех уровней (' + positions(fixed) + ').',
                ),
            );
        if (study)
            notes.push(
                state.answer
                    ? bilingual('This height is in the range.', 'Это значение входит в область значений.')
                    : bilingual(
                          'There are no intersections at this height. The value is outside the range.',
                          'На этой высоте пересечений нет. Значение не входит в область значений.',
                      ),
            );
        else
            notes.push(
                state.answer
                    ? bilingual('This level meets the condition.', 'Этот уровень подходит.')
                    : bilingual('This level does not meet the condition.', 'Этот уровень не подходит.'),
            );
        figure.querySelector('.level-note').textContent = notes.join(' ');
    }
    slider.addEventListener('input', () => select(slider.valueAsNumber));
    select(start);
    host.querySelector('.steps')?.before(figure);
}
