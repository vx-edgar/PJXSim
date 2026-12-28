import { describe, expect, it } from 'vitest';
import { onlyPage, TECH_PARTS, ticksOf } from '../src/report/design';
import { emptyPage } from '../src/report/pages';
import { emptyProject } from '../src/model/project';

describe('the pages of the Technical report and their ticks', () => {
  const on = (t: Record<string, boolean>) => Object.keys(t).filter((k) => t[k]);
  it('one page: the parts that are ticked, or all of them when it is not in the report', () => {
    expect(on(onlyPage(ticksOf(['summary', 'contrast', 'power']), 'light'))).toEqual(['contrast']);
    expect(on(onlyPage(ticksOf(['summary']), 'light'))).toEqual(['brightness', 'contrast', 'sizes', 'sharp']);
    expect(on(ticksOf(TECH_PARTS))).toHaveLength(TECH_PARTS.length);
  });
  it('a page is empty only when all of its parts are', () => {
    const p = emptyProject(); p.settings.ambient = 0;
    expect(emptyPage(p, 'light')).toBeUndefined(); expect(emptyPage(p, 'contrast')![0]).toBe('needs ambient light');
    expect(emptyPage(p, 'schedule')![0]).toBe('no projectors'); expect(emptyPage(p, 'structures')![0]).toBe('no structures'); expect(emptyPage(p, 'summary')).toBeUndefined();
  });
});
