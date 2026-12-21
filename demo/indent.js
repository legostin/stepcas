// Editing a range of lines in the student worksheet. Offsets use the textarea's UTF-16 indices.
const unit = '  ';

export function lineBreak(text, cursor) {
    const line = text.slice(0, cursor).split('\n').at(-1);
    const leading = line.match(/^[ \t]*/)[0];
    const opens = /[:：]\s*$|^\s*\d+\)\s*$/.test(line);
    return '\n' + leading + (opens ? unit : '');
}

export function indentLines(text, start, end, outdent) {
    const a = text.slice(0, start).lastIndexOf('\n') + 1;
    // A selection ending at column zero does not include that final line.
    const stop = end > start && text[end - 1] === '\n' ? end - 1 : end;
    const next = text.indexOf('\n', stop);
    const b = next < 0 ? text.length : next;
    const selected = text.slice(a, b).split('\n');
    const lines = selected.map((s) => (outdent ? s.replace(/^(?:\t| {1,2})/, '') : unit + s));
    const delta = lines[0].length - selected[0].length;
    const replacement = lines.join('\n');
    const left = Math.max(a, start + delta);
    const right = start === end ? left : Math.max(left, end + replacement.length - (b - a));
    return { a, b, replacement, left, right };
}
