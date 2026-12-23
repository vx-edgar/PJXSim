// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { clientHtml, pack, unpack, type ClientData } from '../src/share/payload';

const page = '<html><title>PJX Sim</title><body><!--pjx-client-data--></body></html>';
describe('client file', () => {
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
