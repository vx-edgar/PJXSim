// A small Markdown to HTML converter for the user guide (our own pages, so a subset is enough):
// headings, paragraphs, - and 1. lists, > notes, | tables |, ``` code ```, `code`, **bold**, *italic*, [links](url), ![images](url).
// shortcut: no nested lists or HTML passthrough; switch to a real parser if the guide needs them.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function inline(s: string): string {
  const codes: string[] = [];
  s = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => /^(https?:|data:)/.test(src) ? `<img src="${src}" alt="${alt}">` : `<img src="guide/${src}" srcset="guide/${src} 1.5x" alt="${alt}">`) // our pictures are taken at 1.5 pixels per point
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => /^https?:/.test(href) ? `<a href="${href}" target="_blank" rel="noreferrer">${t}</a>` : `<a href="#${href}">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

export function markdown(md: string): string {
  const lines = md.replace(/\r/g, '').split('\n'), out: string[] = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); i++; continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) { out.push(`<h${h[1].length} id="${slug(h[2])}">${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    const take = (re: RegExp) => { const got: string[] = []; while (i < lines.length && re.test(lines[i])) got.push(lines[i++]); return got; };
    if (/^\s*[-*]\s/.test(l)) { out.push(`<ul>${take(/^\s*[-*]\s/).map((x) => `<li>${inline(x.replace(/^\s*[-*]\s+/, ''))}</li>`).join('')}</ul>`); continue; }
    if (/^\s*\d+\.\s/.test(l)) { out.push(`<ol>${take(/^\s*\d+\.\s/).map((x) => `<li>${inline(x.replace(/^\s*\d+\.\s+/, ''))}</li>`).join('')}</ol>`); continue; }
    if (l.startsWith('>')) { out.push(`<blockquote>${inline(take(/^>/).map((x) => x.replace(/^>\s?/, '')).join(' '))}</blockquote>`); continue; }
    if (l.startsWith('|')) {
      const rows = take(/^\|/).filter((r) => !/^\|[\s:|-]+\|$/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())));
      const [head, ...body] = rows;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    out.push(`<p>${inline(take(/^(?!\s*$|#|```|\s*[-*]\s|\s*\d+\.\s|>|\|).+/).join(' '))}</p>`);
  }
  return out.join('\n');
}
