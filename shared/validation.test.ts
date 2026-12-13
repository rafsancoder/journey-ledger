import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  validateBaseUrl,
  validateJourneyInput,
  validateNavigatePath,
  validateProjectInput,
  validateSelector,
} from './validation.ts';

describe('validateBaseUrl (local-target policy)', () => {
  it.each([
    ['http://localhost:3000', 'http://localhost:3000'],
    ['http://localhost:3000/', 'http://localhost:3000'],
    ['https://127.0.0.1:8443/app/', 'https://127.0.0.1:8443/app'],
    ['http://[::1]:5000', 'http://[::1]:5000'],
    ['HTTP://LOCALHOST', 'http://localhost'],
  ])('accepts and normalises %s', (input, expected) => {
    expect(validateBaseUrl(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    'https://example.com',
    'http://localhost.evil.com',
    'http://127.0.0.1.evil.com',
    'http://192.168.1.10:3000',
    'http://0.0.0.0:3000',
    'ftp://localhost',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'localhost:3000',
    'not a url',
    'http://user:pass@localhost:3000',
    'http://localhost:3000/?x=1',
    'http://localhost:3000/#top',
  ])('rejects %s', (input) => {
    const result = validateBaseUrl(input);
    expect(result.ok).toBe(false);
  });

  it('does not let an @ trick point at another host', () => {
    expect(validateBaseUrl('http://localhost@evil.com').ok).toBe(false);
  });
});

describe('validateNavigatePath', () => {
  it.each(['/', '/checkout', '/shop/items?id=3', '/a/b#section'])('accepts %s', (p) => {
    expect(validateNavigatePath(p)).toBeUndefined();
  });

  it.each([
    'checkout',
    '//evil.com/x',
    '/\\evil.com',
    'http://evil.com',
    '/redirect?to=http://evil.com',
    '/a/../b',
    '/./a',
    '/%2e%2e/secret',
    '/has space',
  ])('rejects %s', (p) => {
    expect(validateNavigatePath(p)).toBeTypeOf('string');
  });
});

describe('validateSelector', () => {
  it.each([
    '#submit',
    '[data-test="save"]',
    'button.primary',
    'ul > li:nth-child(2)',
    'a[href="/x"]',
  ])('accepts CSS selector %s', (s) => expect(validateSelector(s)).toBeUndefined());

  it.each([
    'xpath=//div',
    'text=Save',
    'role=button',
    '//div[@id="a"]',
    '#a >> text=b',
    'internal:role=button',
  ])('rejects non-CSS selector %s', (s) =>
    expect(validateSelector(s)).toBeTypeOf('string'),
  );
});

describe('validateProjectInput', () => {
  const valid = { name: '  Demo Shop ', baseUrl: 'http://localhost:3000/' };

  it('trims, normalises and omits a blank description', () => {
    expect(validateProjectInput({ ...valid, description: '   ' })).toEqual({
      ok: true,
      value: { name: 'Demo Shop', baseUrl: 'http://localhost:3000' },
    });
  });

  it('keeps a real description', () => {
    const result = validateProjectInput({ ...valid, description: 'A shop' });
    expect(result).toMatchObject({ ok: true, value: { description: 'A shop' } });
  });

  it('reports each problem against its own field', () => {
    const result = validateProjectInput({ name: '   ', baseUrl: 'https://example.com' });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(['baseUrl', 'name']);
    }
  });

  it('enforces length limits and field types', () => {
    const tooLong = validateProjectInput({
      name: 'x'.repeat(LIMITS.name + 1),
      baseUrl: 'http://localhost',
    });
    expect(tooLong.ok).toBe(false);
    expect(validateProjectInput({ name: 5, baseUrl: 'http://localhost' }).ok).toBe(false);
    expect(validateProjectInput({ name: 'a', baseUrl: 42 }).ok).toBe(false);
    expect(validateProjectInput(null).ok).toBe(false);
    expect(validateProjectInput([]).ok).toBe(false);
  });

  it('rejects control characters', () => {
    expect(
      validateProjectInput({ name: 'a\u0000b', baseUrl: 'http://localhost' }).ok,
    ).toBe(false);
  });
});

describe('validateJourneyInput', () => {
  const steps = [
    { type: 'navigate', path: '/' },
    { type: 'click', selector: '#go' },
    { type: 'assert-text', selector: 'h1', expectedText: 'Welcome' },
  ];
  const valid = { projectId: 'p1', name: 'Checkout', viewport: 'mobile', steps };

  it('accepts all three step types and keeps their order', () => {
    const result = validateJourneyInput(valid);
    expect(result).toMatchObject({ ok: true });
    if (result.ok)
      expect(result.value.steps.map((s) => s.type)).toEqual([
        'navigate',
        'click',
        'assert-text',
      ]);
  });

  it('requires at least one step', () => {
    const result = validateJourneyInput({ ...valid, steps: [] });
    expect(result).toMatchObject({ ok: false, errors: { steps: expect.any(String) } });
  });

  it('rejects unsupported step types, including script-like ones', () => {
    for (const type of ['evaluate', 'shell', 'script', 'fill', '', 5]) {
      const result = validateJourneyInput({
        ...valid,
        steps: [{ type, selector: '#a', code: 'alert(1)' }],
      });
      expect(result.ok).toBe(false);
    }
  });

  it('points to the exact step field that is wrong', () => {
    const result = validateJourneyInput({
      ...valid,
      steps: [
        { type: 'navigate', path: '/ok' },
        { type: 'click', selector: '' },
        { type: 'assert-text', selector: 'h1', expectedText: '' },
        { type: 'navigate', path: 'https://evil.com' },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual([
        'steps.1.selector',
        'steps.2.expectedText',
        'steps.3.path',
      ]);
    }
  });

  it('rejects a bad viewport, blank name, missing project and duplicate step ids', () => {
    expect(validateJourneyInput({ ...valid, viewport: 'tablet' }).ok).toBe(false);
    expect(validateJourneyInput({ ...valid, name: ' ' }).ok).toBe(false);
    expect(validateJourneyInput({ ...valid, projectId: '' }).ok).toBe(false);
    expect(
      validateJourneyInput({
        ...valid,
        steps: [
          { id: 'a', type: 'click', selector: '#a' },
          { id: 'a', type: 'click', selector: '#b' },
        ],
      }).ok,
    ).toBe(false);
  });

  it('caps the number of steps', () => {
    const many = Array.from({ length: LIMITS.maxSteps + 1 }, () => ({
      type: 'click',
      selector: '#a',
    }));
    expect(validateJourneyInput({ ...valid, steps: many }).ok).toBe(false);
  });

  it('drops unknown extra properties instead of storing them', () => {
    const result = validateJourneyInput({
      ...valid,
      steps: [{ type: 'click', selector: '#a', onload: 'alert(1)' }],
      extra: true,
    });
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.value.steps[0]).toEqual({ type: 'click', selector: '#a' });
      expect('extra' in result.value).toBe(false);
    }
  });
});
