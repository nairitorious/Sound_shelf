import { describe, expect, it } from 'vitest';
import { formatDuration, formatPaise } from './format';

describe('format helpers', () => {
  it('formats paise into INR hiding decimals on whole rupees', () => {
    expect(formatPaise(14900)).toBe('₹149');
    expect(formatPaise(1550)).toBe('₹15.50');
    expect(formatPaise(100000)).toBe('₹1,000');
  });

  it('formats duration in m:ss', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(30)).toBe('0:30');
    expect(formatDuration(0)).toBe('0:00');
  });
});
