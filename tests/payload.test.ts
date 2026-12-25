// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { thinLit, clientHtml, pack, unpack, type ClientData } from '../src/share/payload';

const page = '<html><title>PJxSim</title><body><!--pjx-client-data--></body></html>';
describe('share preview', () => {
  it('packs and unpacks the show', async () => {
    const d = { project: { name: 'Ü 🎭 </script>' }, report: '<p>x</p>', files: {} } as unknown as ClientData;
    const text = await pack(d); expect(text).toMatch(/^[\w+/=]+$/); expect(await unpack(text)).toEqual(d);
  });
  it('a title with markup stays text', async () => {
    const html = await clientHtml(page, { title: '</script><b>"Ü 🎭 $&', poster: 'data:,', data: 'AAAA', videos: [{ name: '"><script>.mp4', type: 'video/mp4', b64: ['BB', 'CC'] }] }).text();
    expect(html).toContain('<title>&#60;/script&#62;&#60;b&#62;&#34;Ü 🎭 $&#38;</title>'); expect(html).not.toContain('<b>');
    expect(html.match(/data-video="&#34;&#62;&#60;script&#62;\.mp4"/g)!.length).toBe(2); expect(html).toContain('id="pjx-data">AAAA</script>');
  });
  it('says so when the page is not in this build', () => { expect(() => clientHtml('<html></html>', { title: '', poster: '', data: '', videos: [] })).toThrow('The client page is missing from this build'); });
});

describe('thinLit', () => {
  it('puts like samples together and keeps area and average', () => {
    const lit = Array.from({ length: 5000 }, (_, i) => ({ lux: 100 + (i % 50), pix: 4 + (i % 7) / 10, area: 0.01 })), t = thinLit(lit);
    const area = (a: typeof lit) => a.reduce((s, x) => s + x.area, 0), avg = (a: typeof lit) => a.reduce((s, x) => s + x.lux * x.area, 0) / area(a);
    expect(t.length).toBeLessThan(400); expect(area(t)).toBeCloseTo(50, 1); expect(Math.abs(avg(t) / avg(lit) - 1)).toBeLessThan(0.01);
    expect(thinLit([])).toEqual([]);
  });
  it('keeps surfaces of another gain apart, for the nits', () => {
    const x = { lux: 100, pix: 4, area: 1 };
    expect(thinLit([{ ...x, gain: 1 }, { ...x, gain: 0.5 }, x])).toEqual([{ ...x, area: 2 }, { ...x, gain: 0.5 }]);
  });
});
