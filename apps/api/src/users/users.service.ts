import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdatePreferenceDto } from './dto/update-preference.dto.js';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) { }

  // Helper konversi string "HH:mm" ke Date (untuk tipe @db.Time Prisma)
  private parseTime(timeStr: string): Date {
    if (typeof timeStr !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr)) {
      throw new BadRequestException(['Format waktu harus HH:mm (00:00 - 23:59)']);
    }
    const date = new Date(`1970-01-01T${timeStr}:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(['Format waktu tidak valid']);
    }
    return date;
  }

  // Helper konversi Date ke string "HH:mm"
  private formatTime(date: Date): string {
    return date.toISOString().substring(11, 16);
  }

  // Helper mengubah "HH:mm" menjadi total menit (0 - 1439) untuk kalkulasi
  private timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  // Helper algoritma mendeteksi tumpang tindih waktu
  private isOverlap(start1: string, end1: string, start2: string, end2: string): boolean {
    const s1 = this.timeToMinutes(start1);
    const e1 = this.timeToMinutes(end1);
    const s2 = this.timeToMinutes(start2);
    const e2 = this.timeToMinutes(end2);

    const checkInRange = (time: number, start: number, end: number) => {
      if (start < end) return time > start && time < end;
      return time > start || time < end; // Menangani kasus melewati tengah malam
    };

    // Jika salah satu ujung waktu bersilangan di dalam rentang waktu lainnya
    if (checkInRange(s1, s2, e2) || checkInRange(e1, s2, e2)) return true;
    if (checkInRange(s2, s1, e1) || checkInRange(e2, s1, e1)) return true;
    // Jika rentang waktunya sama persis
    if (s1 === s2 && e1 === e2) return true;

    return false;
  }

  async savePreferences(userId: string, dto: UpdatePreferenceDto, isCreate: boolean) {
    // Validasi 1: Jam mulai dan selesai tidak boleh sama
    if (dto.sleep_hours.start === dto.sleep_hours.end) {
      throw new BadRequestException(['Jam mulai dan selesai tidur tidak boleh sama']);
    }
    if (dto.productive_hours.start === dto.productive_hours.end) {
      throw new BadRequestException(['Jam mulai dan selesai produktif tidak boleh sama']);
    }

    // Validasi 2: Jam tidur dan jam produktif tidak boleh tumpang tindih
    if (
      this.isOverlap(
        dto.sleep_hours.start,
        dto.sleep_hours.end,
        dto.productive_hours.start,
        dto.productive_hours.end,
      )
    ) {
      throw new BadRequestException(['Jam tidur dan jam produktif tidak boleh tumpang tindih']);
    }

    // Pengecekan eksistensi user (untuk POST & PUT) serta preferensi awal (untuk PUT)
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan.');
    }
    if (!isCreate && (!user.sleep_time_start || !user.productive_time_start)) {
      throw new NotFoundException('Data preferensi belum ditemukan. Silakan lengkapi onboarding terlebih dahulu.');
    }

    // Simpan ke database
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        sleep_time_start: this.parseTime(dto.sleep_hours.start),
        sleep_time_end: this.parseTime(dto.sleep_hours.end),
        productive_time_start: this.parseTime(dto.productive_hours.start),
        productive_time_end: this.parseTime(dto.productive_hours.end),
      },
    });

    return {
      statusCode: isCreate ? 201 : 200,
      message: isCreate ? 'Preferensi berhasil disimpan' : 'Preferensi berhasil diperbarui',
    };
  }

  async getPreferences(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user || !user.sleep_time_start || !user.productive_time_start) {
      throw new NotFoundException('Data preferensi belum ditemukan.');
    }

    return {
      statusCode: 200,
      sleep_hours: {
        start: this.formatTime(user.sleep_time_start),
        end: this.formatTime(user.sleep_time_end!),
      },
      productive_hours: {
        start: this.formatTime(user.productive_time_start),
        end: this.formatTime(user.productive_time_end!),
      },
    };
  }
}