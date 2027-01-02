export const REVIEWABLE_SESSION_TYPES = ['Tugas', 'Self-Study'] as const;
export type ReviewableSessionType = (typeof REVIEWABLE_SESSION_TYPES)[number];

export const UNREVIEWED_STATUS = 'Belum';
export const COMPLETED_STATUS = 'Selesai';
export const PARTIAL_STATUS = 'Sebagian';
export const CANCELLED_STATUS = 'Dibatalkan';

export const REVIEW_COMPLETION_STATUSES = [
    COMPLETED_STATUS,
    PARTIAL_STATUS,
    CANCELLED_STATUS,
    UNREVIEWED_STATUS,
] as const;

export type ReviewCompletionStatus = (typeof REVIEW_COMPLETION_STATUSES)[number];

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;

export const REMINDER_DELAY_MINUTES = 15;
export const REMINDER_DELAY_MS = REMINDER_DELAY_MINUTES * MINUTE_MS;

export const AUTO_UNCONFIRM_HOURS = 24;
export const AUTO_UNCONFIRM_MS = AUTO_UNCONFIRM_HOURS * HOUR_MS;

export const MIN_ACTUAL_DURATION_HOURS = 0;
export const MAX_ACTUAL_DURATION_HOURS = 24;

export const MIN_CONFIDENCE_RATING = 1;
export const MAX_CONFIDENCE_RATING = 5;

export const REVIEW_MESSAGES = {
    pendingListSuccess: 'Daftar sesi menunggu review berhasil diambil',
    reviewSavedSuccess: 'Review berhasil disimpan',
    invalidScheduleId: 'Format schedule_id tidak valid (harus UUID)',
    invalidIncludeExpired:
        "Parameter include_expired harus berupa nilai boolean ('true' atau 'false')",
    actualDurationNotNumber: 'actual_duration_hours harus berupa angka yang valid',
    actualDurationNegative: 'actual_duration_hours tidak boleh bernilai negatif',
    actualDurationTooLarge: `actual_duration_hours maksimal ${MAX_ACTUAL_DURATION_HOURS} jam per sesi`,
    invalidCompletionStatus:
        "completion_status harus berupa 'Selesai', 'Sebagian', 'Dibatalkan', atau 'Belum'",
    invalidConfidenceRating: 'new_confidence_rating harus bernilai antara 1 hingga 5',
    classScheduleNotReviewable: 'Jadwal kelas tidak memerlukan review sesi belajar.',
    sessionNotEnded: 'Sesi belajar belum berakhir sehingga belum dapat direview.',
    forbidden: 'Anda tidak memiliki izin untuk menyimpan review pada jadwal ini.',
    notFound: 'Jadwal dengan ID tersebut tidak ditemukan.',
    alreadyReviewed:
        'Jadwal ini sudah pernah direview sebelumnya dan tidak dapat diubah lagi.',
} as const;

export interface ReviewOutcomeMeta {
    needsReschedule: boolean;
    nextActionSuggestion: string;
}

export const REVIEW_OUTCOMES: Record<ReviewCompletionStatus, ReviewOutcomeMeta> = {
    Selesai: {
        needsReschedule: false,
        nextActionSuggestion:
            'Sesi selesai! Progres belajar dan tingkat pemahaman mata kuliah telah diperbarui.',
    },
    Sebagian: {
        needsReschedule: true,
        nextActionSuggestion:
            'Tugas belum selesai, algoritma akan merekomendasikan sisa durasi di penjadwalan berikutnya',
    },
    Belum: {
        needsReschedule: true,
        nextActionSuggestion:
            'Sesi belum terselesaikan, sisa durasi akan dipindahkan ke slot kosong berikutnya sebelum deadline.',
    },
    Dibatalkan: {
        needsReschedule: false,
        nextActionSuggestion:
            'Sesi ditandai dibatalkan. Anda dapat menyusun ulang jadwal kapan saja jika masih diperlukan.',
    },
};