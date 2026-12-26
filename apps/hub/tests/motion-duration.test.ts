import { expect, test } from 'vitest';
import { motionMilliseconds } from '../src/lib/motion-duration.ts';

test('motion tokens keep their duration across CSS minification', () => {
  expect(motionMilliseconds('340ms')).toBe(340);
  expect(motionMilliseconds(' .34s ')).toBe(340);
  expect(motionMilliseconds('0.76s')).toBe(760);
  expect(motionMilliseconds('125.5ms')).toBe(125.5);
  expect(motionMilliseconds('1.5S')).toBe(1500);
});

test('disabled, missing and malformed durations do not animate', () => {
  for (const value of ['0s', '0ms', '', '340', '3 seconds', '-4ms', 'Infinitys', '1ms junk']) {
    expect(motionMilliseconds(value)).toBe(0);
  }
});
