import type { FormulaLocale } from './formulaLocale';

/**
 * Dates as the workbook counts them.
 *
 * A date cell holds a number: the days since 1899-12-30, the way a spreadsheet
 * counts them. The day 1900-02-29 that the count holds but the calendar never had
 * shifts every earlier day by one, so the days below 60 are moved back.
 */

const MS_PER_DAY = 86_400_000;
/** 1899-12-30 is the day the count starts from. */
const EPOCH = Date.UTC(1899, 11, 30);
/** 1904-01-01 is day 0 in the 1904 system and day 1462 in the 1900 system. */
const EPOCH_1904_OFFSET = 1462;

/** Converts a 1904-epoch serial number to the 1900-epoch serial used by the engine. */
export function date1904To1900(serial: number): number {
  const shifted = serial + EPOCH_1904_OFFSET;
  // The 1904 system has no fictional 1900-02-29 (serial 60), so earlier dates are 1461 days apart.
  return shifted <= 60 ? shifted - 1 : shifted;
}

export function serialToDate(serial: number): Date {
  const days = serial < 60 ? serial + 1 : serial;
  return new Date(EPOCH + days * MS_PER_DAY);
}

/** The number of the day a date falls on. */
export function dateToSerial(date: Date): number {
  const days = Math.round((date.getTime() - EPOCH) / MS_PER_DAY);
  return days < 60 ? days - 1 : days;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** The date as `YYYY-MM-DD`, the spelling every file format understands. */
export function serialToIsoDate(serial: number): string {
  const date = serialToDate(serial);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** The date and the time as `YYYY-MM-DDTHH:MM:SS`. */
export function serialToIsoDateTime(serial: number): string {
  const date = serialToDate(serial);
  const time = date.getTime() - Math.floor(date.getTime() / MS_PER_DAY) * MS_PER_DAY;
  const hours = Math.floor(time / 3_600_000);
  const minutes = Math.floor((time - hours * 3_600_000) / 60_000);
  const seconds = Math.floor((time - hours * 3_600_000 - minutes * 60_000) / 1000);
  return `${serialToIsoDate(serial)}T${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** The date the way the locale writes it: `06.12.2026` in German, `12/6/2026` in English. */
export function formatDateValue(serial: number, locale: FormulaLocale): string {
  const date = serialToDate(serial);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  if (locale === 'de') return `${pad(day)}.${pad(month)}.${year}`;
  return `${month}/${day}/${year}`;
}

/** The date and the time the way the locale writes it. */
export function formatDateTimeValue(serial: number, locale: FormulaLocale): string {
  const wholeDay = Math.floor(serial);
  const roundedSeconds = Math.round((serial - wholeDay) * 86_400);
  const carryDay = roundedSeconds >= 86_400 ? 1 : 0;
  const totalSeconds = roundedSeconds - carryDay * 86_400;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const day = formatDateValue(wholeDay + carryDay, locale);
  if (locale === 'de') return `${day} ${pad(hours)}:${pad(minutes)}`;
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  const suffix = hours < 12 ? 'AM' : 'PM';
  return `${day} ${hours12}:${pad(minutes)} ${suffix}`;
}

/** The time of the day a number holds, without the day that may carry it. */
function timeOfDay(serial: number): { hours: number; minutes: number; seconds: number } {
  const total = Math.round((serial - Math.floor(serial)) * 86_400) % 86_400;
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** The time of the day the way the locale writes it: `14:30` in German, `2:30 PM` in English. */
export function formatTimeValue(serial: number, locale: FormulaLocale): string {
  const { hours, minutes } = timeOfDay(serial);
  if (locale === 'de') return `${pad(hours)}:${pad(minutes)}`;
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** The time of the day as the OpenDocument spelling writes it: `PT14H30M00S`. */
export function serialToIsoTime(serial: number): string {
  const { hours, minutes, seconds } = timeOfDay(serial);
  return `PT${pad(hours)}H${pad(minutes)}M${pad(seconds)}S`;
}

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const ISO_DATE_TIME = /^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const DMY_DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const DMY_DATE_TIME = /^(\d{1,2})\.(\d{1,2})\.(\d{4})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const MDY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function daysFromParts(year: number, month: number, day: number): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return dateToSerial(date);
}

function withTime(days: number, hours: number, minutes: number, seconds: number): number | null {
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return days + (hours * 3600 + minutes * 60 + seconds) / 86_400;
}

/**
 * The number a date the user typed stands for, or null when the text is no date.
 * Both spellings the locale writes are read: `2026-12-06` and `06.12.2026`, the
 * English one `12/06/2026`.
 */
export function parseDateInput(raw: string, locale: FormulaLocale): number | null {
  const text = raw.trim();
  if (!text) return null;

  const isoTime = ISO_DATE_TIME.exec(text);
  if (isoTime) {
    const days = daysFromParts(Number(isoTime[1]), Number(isoTime[2]), Number(isoTime[3]));
    if (days === null) return null;
    return withTime(days, Number(isoTime[4]), Number(isoTime[5]), Number(isoTime[6] ?? 0));
  }

  const iso = ISO_DATE.exec(text);
  if (iso) {
    return daysFromParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  if (locale === 'de') {
    const dmyTime = DMY_DATE_TIME.exec(text);
    if (dmyTime) {
      const days = daysFromParts(Number(dmyTime[3]), Number(dmyTime[2]), Number(dmyTime[1]));
      if (days === null) return null;
      return withTime(days, Number(dmyTime[4]), Number(dmyTime[5]), Number(dmyTime[6] ?? 0));
    }
    const dmy = DMY_DATE.exec(text);
    if (dmy) {
      return daysFromParts(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    }
    return null;
  }

  const mdy = MDY_DATE.exec(text);
  if (mdy) {
    return daysFromParts(Number(mdy[3]), Number(mdy[1]), Number(mdy[2]));
  }
  return null;
}

const TIME_OF_DAY = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/**
 * The number a time the user typed stands for: the part of a day it names, so a cell
 * formatted as a time holds `14:30` as a quarter past two in the afternoon.
 */
export function parseTimeInput(raw: string): number | null {
  const match = TIME_OF_DAY.exec(raw.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return (hours * 3600 + minutes * 60 + seconds) / 86_400;
}
