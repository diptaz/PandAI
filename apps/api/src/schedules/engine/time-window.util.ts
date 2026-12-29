import {
    type DayOfWeek,
    type MinuteInterval,
    type TimeInterval,
    VALID_DAYS_OF_WEEK,
} from './scheduling.types.js';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const MINUTES_PER_DAY = 24 * 60;
export const WIB_OFFSET_MS = 7 * HOUR_MS;

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
    const match = DATE_REGEX.exec(dateStr);
    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day
    ) {
        return null;
    }

    return { year, month, day };
}

export function isValidDateString(value: unknown): value is string {
    if (typeof value !== 'string') {
        return false;
    }
    return parseDateParts(value) !== null;
}

export function getWibDateString(date: Date): string {
    const wib = new Date(date.getTime() + WIB_OFFSET_MS);
    const year = wib.getUTCFullYear();
    const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
    const day = String(wib.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function getWibDayStartUtc(dateStr: string): Date {
    const parts = parseDateParts(dateStr);
    if (!parts) {
        throw new Error(`Tanggal tidak valid: ${dateStr}`);
    }
    return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0) - WIB_OFFSET_MS);
}

export function getWibDayEndUtc(dateStr: string): Date {
    return new Date(getWibDayStartUtc(dateStr).getTime() + DAY_MS);
}

export function addDaysToDateString(dateStr: string, days: number): string {
    const parts = parseDateParts(dateStr);
    if (!parts) {
        throw new Error(`Tanggal tidak valid: ${dateStr}`);
    }
    const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function diffDaysDateString(startDateStr: string, endDateStr: string): number {
    const startParts = parseDateParts(startDateStr);
    const endParts = parseDateParts(endDateStr);
    if (!startParts || !endParts) {
        throw new Error(`Rentang tanggal tidak valid: ${startDateStr} - ${endDateStr}`);
    }
    const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
    const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);
    return Math.round((endUtc - startUtc) / DAY_MS);
}

export function getWibDayOfWeek(dateStr: string): DayOfWeek {
    const parts = parseDateParts(dateStr);
    if (!parts) {
        throw new Error(`Tanggal tidak valid: ${dateStr}`);
    }
    const dayIndex = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
    return VALID_DAYS_OF_WEEK[dayIndex];
}

export function normalizeDayOfWeek(raw: string): DayOfWeek | null {
    const normalized = raw.trim().toLowerCase();
    for (const day of VALID_DAYS_OF_WEEK) {
        if (day.toLowerCase() === normalized) {
            return day;
        }
    }
    return null;
}

export function extractMinutesFromDbTime(date: Date): number {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function ceilDateToStepMinutes(date: Date, stepMinutes: number): Date {
    const stepMs = stepMinutes * MINUTE_MS;
    if (stepMs <= 0) {
        return new Date(date.getTime());
    }
    return new Date(Math.ceil(date.getTime() / stepMs) * stepMs);
}

/**
 * Memecah rentang menit harian (0..1440).
 * Rentang lintas tengah malam (mis. 23:00–05:00) dipecah menjadi [0, 300] dan [1380, 1440].
 */
export function expandDailyMinuteRange(startMin: number, endMin: number): MinuteInterval[] {
    const clampedStart = Math.max(0, Math.min(MINUTES_PER_DAY, startMin));
    const clampedEnd = Math.max(0, Math.min(MINUTES_PER_DAY, endMin));

    if (clampedStart === clampedEnd) {
        return [];
    }

    if (clampedStart < clampedEnd) {
        return [{ startMin: clampedStart, endMin: clampedEnd }];
    }

    const parts: MinuteInterval[] = [];
    if (clampedEnd > 0) {
        parts.push({ startMin: 0, endMin: clampedEnd });
    }
    if (clampedStart < MINUTES_PER_DAY) {
        parts.push({ startMin: clampedStart, endMin: MINUTES_PER_DAY });
    }
    return parts;
}

export function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
    const valid = intervals
        .filter((item) => item.endMs > item.startMs)
        .sort((a, b) => (a.startMs !== b.startMs ? a.startMs - b.startMs : a.endMs - b.endMs));

    if (valid.length === 0) {
        return [];
    }

    const merged: TimeInterval[] = [{ startMs: valid[0].startMs, endMs: valid[0].endMs }];

    for (let i = 1; i < valid.length; i++) {
        const current = valid[i];
        const last = merged[merged.length - 1];
        if (current.startMs <= last.endMs) {
            if (current.endMs > last.endMs) {
                last.endMs = current.endMs;
            }
        } else {
            merged.push({ startMs: current.startMs, endMs: current.endMs });
        }
    }

    return merged;
}

export function subtractIntervals(
    available: readonly TimeInterval[],
    busy: readonly TimeInterval[],
): TimeInterval[] {
    const mergedAvailable = mergeIntervals(available);
    if (mergedAvailable.length === 0) {
        return [];
    }

    const mergedBusy = mergeIntervals(busy);
    if (mergedBusy.length === 0) {
        return mergedAvailable;
    }

    const freeSlots: TimeInterval[] = [];
    let busyIndex = 0;

    for (const avail of mergedAvailable) {
        let cursor = avail.startMs;

        while (busyIndex < mergedBusy.length && mergedBusy[busyIndex].endMs <= cursor) {
            busyIndex++;
        }

        let scanIndex = busyIndex;
        while (scanIndex < mergedBusy.length && mergedBusy[scanIndex].startMs < avail.endMs) {
            const block = mergedBusy[scanIndex];
            if (block.startMs > cursor) {
                freeSlots.push({ startMs: cursor, endMs: block.startMs });
            }
            if (block.endMs > cursor) {
                cursor = block.endMs;
            }
            if (cursor >= avail.endMs) {
                break;
            }
            scanIndex++;
        }

        if (cursor < avail.endMs) {
            freeSlots.push({ startMs: cursor, endMs: avail.endMs });
        }
    }

    return freeSlots;
}

export function formatHoursLabel(hours: number): string {
    const rounded = Math.round(hours * 10) / 10;
    return `${rounded} jam`;
}