import { describe, it, expect } from 'vitest';
import { markdown } from '../src/ui/markdown';

describe('guide markdown', () => {
  it('renders blocks and inline marks', () => {
    const h = markdown('# Title\n\nSome **bold** and *it* and `a<b`.\nSecond line.\n\n- one\n- two\n\n1. first\n\n> note\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nx < y\n```');
    expect(h).toContain('<h1 id="title">Title</h1>');
    expect(h).toContain('<p>Some <strong>bold</strong> and <em>it</em> and <code>a&lt;b</code>. Second line.</p>');
    expect(h).toContain('<ul><li>one</li><li>two</li></ul>');
    expect(h).toContain('<ol><li>first</li></ol>');
    expect(h).toContain('<blockquote>note</blockquote>');
    expect(h).toContain('<thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody>');
    expect(h).toContain('<pre><code>x &lt; y</code></pre>');
  });
  it('escapes HTML and keeps links safe', () => {
    expect(markdown('<script>x</script> [t](javascript:alert)')).not.toContain('<script>');
    expect(markdown('[site](https://example.com)')).toContain('target="_blank"');
    expect(markdown('[x](javascript:alert(1))')).toContain('href="#javascript');
  });
});
