import { describe, expect, it } from 'vitest';
import { standaloneCss } from '../src/ui/snapshot';
import css from '../src/ui/styles.css?raw';

describe('snapshot stylesheet', () => {
  it('turns every :host rule into a wrapper rule, whatever the quotes', () => {
    expect(standaloneCss(`:host { a: 1 } :host([data-theme="dark"]) { b: 2 } :host([hidden]) { c: 3 }`)).toBe(
      `.snap { a: 1 } .snap[data-theme="dark"] { b: 2 } .snap[hidden] { c: 3 }`,
    );
  });

  it('leaves no :host in the real stylesheet', () => {
    const out = standaloneCss(css);
    expect(out).not.toContain(':host');
    expect(out).toContain('.snap[data-theme="dark"]');
  });
});
