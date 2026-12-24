import { describe, expect, it } from 'vitest';
import {
    addDaysToDateString,
    ceilDateToStepMinutes,
    diffDaysDateString,
    expandDailyMinuteRange,
    extractMinutesFromDbTime,
    formatHoursLabel,
    getWibDateString,
    getWibDayEndUtc,
    getWibDayOfWeek,
    getWibDayStartUtc,
    isValidDateString,
    mergeIntervals,
    normalizeDayOfWeek,
    subtractIntervals,
} from './time-window.util.js';

describe('time-window.util', () => {
    it('harus memvalidasi format YYYY-MM-DD dan menolak tanggal kalender tidak valid', () => {
        expect(isValidDateString('2026-11-10')).toBe(true);
        expect(isValidDateString('2024-02-29')).toBe(true);
        expect(isValidDateString('2026-02-29')).toBe(false);
        expect(isValidDateString('2026-13-01')).toBe(false);
        expect(isValidDateString('10-11-2026')).toBe(false);
        expect(isValidDateString(null)).toBe(false);
    });

    it('harus mengonversi UTC ke tanggal WIB dengan benar di rentang 00:00-06:59 WIB', () => {
        // 2026-11-09T17:30:00Z === 2026-11-10 00:30 WIB
        const date = new Date('2026-11-09T17:30:00.000Z');
        expect(getWibDateString(date)).toBe('2026-11-10');
        expect(getWibDayStartUtc('2026-11-10').toISOString()).toBe('2026-11-09T17:00:00.000Z');
        expect(getWibDayEndUtc('2026-11-10').toISOString()).toBe('2026-11-10T17:00:00.000Z');
    });

    it('harus menghitung penambahan hari, selisih hari, dan day_of_week dalam WIB', () => {
        expect(addDaysToDateString('2026-11-30', 1)).toBe('2026-12-01');
        expect(diffDaysDateString('2026-11-01', '2026-11-30')).toBe(29);
        expect(getWibDayOfWeek('2026-11-13')).toBe('Friday');
        expect(normalizeDayOfWeek('  friday ')).toBe('Friday');
        expect(normalizeDayOfWeek('Jumat')).toBeNull();
    });

    it('harus membaca kolom TIME Postgres menggunakan komponen UTC dan membulatkan waktu ke atas', () => {
        const dbTime = new Date('1970-01-01T08:30:00.000Z');
        expect(extractMinutesFromDbTime(dbTime)).toBe(510);

        const now = new Date('2026-11-10T04:17:10.000Z'); // 11:17:10 WIB
        expect(ceilDateToStepMinutes(now, 15).toISOString()).toBe('2026-11-10T04:30:00.000Z');

        const exact = new Date('2026-11-10T04:30:00.000Z');
        expect(ceilDateToStepMinutes(exact, 15).toISOString()).toBe('2026-11-10T04:30:00.000Z');
    });

    it('harus memecah jam tidur lintas tengah malam menjadi dua segmen harian', () => {
        expect(expandDailyMinuteRange(23 * 60, 5 * 60)).toEqual([
            { startMin: 0, endMin: 300 },
            { startMin: 1380, endMin: 1440 },
        ]);
        expect(expandDailyMinuteRange(8 * 60, 20 * 60)).toEqual([
            { startMin: 480, endMin: 1200 },
        ]);
        expect(expandDailyMinuteRange(10 * 60, 10 * 60)).toEqual([]);
    });

    it('harus menggabungkan blok sibuk tumpang tindih dan mengekstrak slot kosong secara akurat', () => {
        const merged = mergeIntervals([
            { startMs: 300, endMs: 500 },
            { startMs: 100, endMs: 250 },
            { startMs: 200, endMs: 350 },
            { startMs: 600, endMs: 600 },
        ]);
        expect(merged).toEqual([{ startMs: 100, endMs: 500 }]);

        const free = subtractIntervals(
            [{ startMs: 0, endMs: 1000 }],
            [
                { startMs: 100, endMs: 300 },
                { startMs: 250, endMs: 400 },
                { startMs: 700, endMs: 900 },
            ],
        );
        expect(free).toEqual([
            { startMs: 0, endMs: 100 },
            { startMs: 400, endMs: 700 },
            { startMs: 900, endMs: 1000 },
        ]);
    });

    it('harus memformat label jam dengan rapi', () => {
        expect(formatHoursLabel(2)).toBe('2 jam');
        expect(formatHoursLabel(1.5)).toBe('1.5 jam');
    });
});