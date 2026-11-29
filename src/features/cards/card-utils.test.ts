import { describe, it, expect } from 'vitest';
import {
  daysUntilDeadline,
  errorMessage,
  formatDeadline,
  textOn,
  toDateInput,
  toDeadlineIso,
} from './card-utils';

describe('deadline date helpers', () => {
  it('shows the stored UTC date and nothing for an empty deadline', () => {
    expect(toDateInput('2026-11-01T00:00:00.000Z')).toBe('2026-11-01');
    expect(toDateInput(null)).toBe('');
    expect(toDateInput(undefined)).toBe('');
  });

  it('stores a picked date as UTC midnight and an empty field as no deadline', () => {
    expect(toDeadlineIso('2026-11-01')).toBe('2026-11-01T00:00:00.000Z');
    expect(toDeadlineIso('')).toBeNull();
  });
});

describe('deadline as a calendar date in any time zone (FE-3)', () => {
  const due = '2027-03-15T00:00:00.000Z';
  const at = (iso: string) => new Date(iso).getTime();

  it('formats the stored UTC date, whatever the process time zone', () => {
    expect(formatDeadline(due, 'en-US')).toBe('3/15/2027');
    expect(formatDeadline(due, 'uk-UA')).toBe('15.03.2027');
  });

  it.each([
    // [time zone, user's wall clock as an instant, days left]
    ['America/New_York', '2027-03-14T23:30:00-04:00', 1], // evening before: UTC is already 3/15
    ['America/New_York', '2027-03-15T20:00:00-04:00', 0], // still the due day locally
    ['America/New_York', '2027-03-16T00:30:00-04:00', -1],
    ['Europe/Kyiv', '2027-03-14T23:30:00+02:00', 1],
    ['Europe/Kyiv', '2027-03-15T01:00:00+02:00', 0], // UTC is still 3/14
    ['Europe/Kyiv', '2027-03-15T23:59:00+02:00', 0],
    ['Europe/Kyiv', '2027-03-16T00:30:00+02:00', -1], // UTC is still 3/15
    ['UTC', '2027-03-15T23:59:59Z', 0],
  ])('in %s at %s the deadline is %i day(s) away', (timeZone, now, days) => {
    expect(daysUntilDeadline(due, at(now), timeZone)).toBe(days);
  });

  it('counts whole days across a DST change', () => {
    // Kyiv switches to summer time on 2027-03-28.
    expect(
      daysUntilDeadline('2027-04-01T00:00:00.000Z', at('2027-03-25T12:00:00+02:00'), 'Europe/Kyiv')
    ).toBe(7);
  });
});

describe('errorMessage', () => {
  it('uses the message of an Error and a generic text otherwise', () => {
    expect(errorMessage(new Error('Boom'))).toBe('Boom');
    expect(errorMessage(new Error(''))).toBe('Request failed');
    expect(errorMessage('plain string')).toBe('Request failed');
    expect(errorMessage(undefined)).toBe('Request failed');
  });
});

describe('textOn', () => {
  it('picks white on dark and black on light backgrounds', () => {
    expect(textOn('#000000')).toBe('#ffffff');
    expect(textOn('#1e3a8a')).toBe('#ffffff');
    expect(textOn('#ffffff')).toBe('#000000');
    expect(textOn('#fde047')).toBe('#000000');
  });

  it('falls back to black for an unparsable colour', () => {
    expect(textOn('not-a-colour')).toBe('#000000');
  });
});
