import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProfileCompletenessResponse, ProfileMissingItem } from './profile-completeness.types.js';

@Injectable()
export class ProfileCompletenessService {
    constructor(private readonly prisma: PrismaService) { }

    async getProfileCompleteness(userId: string): Promise<ProfileCompletenessResponse> {
        const [user, totalRoutines, totalCourses] = await Promise.all([
            this.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    sleep_time_start: true,
                    sleep_time_end: true,
                    productive_time_start: true,
                    productive_time_end: true,
                },
            }),
            this.prisma.routine.count({
                where: { user_id: userId },
            }),
            this.prisma.course.count({
                where: {
                    user_id: userId,
                    confidence_level: {
                        gte: 1,
                        lte: 5,
                    },
                },
            }),
        ]);

        if (!user) {
            throw new UnauthorizedException('Sesi telah berakhir, silakan login kembali');
        }

        const hasActiveHours = Boolean(
            user.sleep_time_start &&
            user.sleep_time_end &&
            user.productive_time_start &&
            user.productive_time_end,
        );
        const hasRoutines = totalRoutines >= 1;
        const hasCourses = totalCourses >= 1;

        const missingItems: ProfileMissingItem[] = [];

        if (!hasActiveHours) {
            missingItems.push({
                field: 'active_hours',
                label: 'Jam aktif dan jam tidur',
                is_blocking: false,
                message:
                    'Lengkapi jam tidur dan jam produktif agar batas waktu penjadwalan lebih akurat.',
            });
        }

        if (!hasRoutines) {
            missingItems.push({
                field: 'routines',
                label: 'Agenda rutin mingguan',
                is_blocking: false,
                message:
                    'Tambahkan agenda rutin agar jadwal tetap tidak bertabrakan (opsional, tidak mengunci fitur).',
            });
        }

        if (!hasCourses) {
            missingItems.push({
                field: 'courses',
                label: 'Mata kuliah beserta tingkat pemahaman',
                is_blocking: true,
                message:
                    'Minimal 1 mata kuliah beserta tingkat pemahaman (1-5) wajib diisi untuk mengakses prioritas Hari Ini dan penjadwalan otomatis.',
            });
        }

        return {
            statusCode: 200,
            message: 'Status kelengkapan profil berhasil diambil',
            is_profile_complete: hasActiveHours && hasRoutines && hasCourses,
            can_access_features: hasCourses,
            components: {
                active_hours: {
                    is_complete: hasActiveHours,
                    is_blocking: false,
                },
                routines: {
                    is_complete: hasRoutines,
                    total_routines: totalRoutines,
                    is_blocking: false,
                },
                courses: {
                    is_complete: hasCourses,
                    total_courses: totalCourses,
                    is_blocking: true,
                },
            },
            missing_items: missingItems,
        };
    }

    async hasRequiredCourses(userId: string): Promise<boolean> {
        const validCoursesCount = await this.prisma.course.count({
            where: {
                user_id: userId,
                confidence_level: {
                    gte: 1,
                    lte: 5,
                },
            },
        });

        return validCoursesCount >= 1;
    }
}