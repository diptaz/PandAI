import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };

  const userId = '550e8400-e29b-41d4-a716-446655440000';

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPreferences', () => {
    it('should return formatted preferences (200) when user has saved preferences', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: userId,
        sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
        sleep_time_end: new Date('1970-01-01T06:00:00.000Z'),
        productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
        productive_time_end: new Date('1970-01-01T12:00:00.000Z'),
      });

      const result = await service.getPreferences(userId);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: userId } });
      expect(result).toEqual({
        statusCode: 200,
        sleep_hours: { start: '23:00', end: '06:00' },
        productive_hours: { start: '08:00', end: '12:00' },
      });
    });

    it('should throw NotFoundException (404) when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getPreferences(userId)).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException (404) when user preferences are still null', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: userId,
        sleep_time_start: null,
        sleep_time_end: null,
        productive_time_start: null,
        productive_time_end: null,
      });

      await expect(service.getPreferences(userId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('savePreferences', () => {
    const validDto = {
      sleep_hours: { start: '23:00', end: '06:00' },
      productive_hours: { start: '08:00', end: '12:00' },
    };

    it('should create preferences (201) when isCreate=true and user exists', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: userId });
      prisma.user.update.mockResolvedValue({ id: userId });

      const result = await service.savePreferences(userId, validDto, true);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: {
          sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
          sleep_time_end: new Date('1970-01-01T06:00:00.000Z'),
          productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
          productive_time_end: new Date('1970-01-01T12:00:00.000Z'),
        },
      });
      expect(result).toEqual({
        statusCode: 201,
        message: 'Preferensi berhasil disimpan',
      });
    });

    it('should update preferences (200) when isCreate=false and existing preferences exist', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: userId,
        sleep_time_start: new Date('1970-01-01T22:00:00.000Z'),
        productive_time_start: new Date('1970-01-01T09:00:00.000Z'),
      });
      prisma.user.update.mockResolvedValue({ id: userId });

      const result = await service.savePreferences(userId, validDto, false);

      expect(result).toEqual({
        statusCode: 200,
        message: 'Preferensi berhasil diperbarui',
      });
    });

    it('should allow touching boundary times without overlap (e.g. 23:00-06:00 and 06:00-09:00)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: userId });
      prisma.user.update.mockResolvedValue({ id: userId });

      const result = await service.savePreferences(
        userId,
        {
          sleep_hours: { start: '23:00', end: '06:00' },
          productive_hours: { start: '06:00', end: '09:00' },
        },
        true,
      );

      expect(result.statusCode).toBe(201);
    });

    it('should throw NotFoundException (404) on POST (isCreate=true) when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.savePreferences(userId, validDto, true)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException (404) on PUT (isCreate=false) when onboarding preferences do not exist yet', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: userId,
        sleep_time_start: null,
        productive_time_start: null,
      });

      await expect(service.savePreferences(userId, validDto, false)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when sleep start equals sleep end', async () => {
      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '23:00', end: '23:00' },
            productive_hours: { start: '08:00', end: '12:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when productive start equals productive end', async () => {
      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '23:00', end: '06:00' },
            productive_hours: { start: '08:00', end: '08:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when ranges overlap across midnight (sleep 23:00-06:00 vs prod 05:00-08:00)', async () => {
      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '23:00', end: '06:00' },
            productive_hours: { start: '05:00', end: '08:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when one range is completely inside the other (sleep 01:00-09:00 vs prod 03:00-05:00)', async () => {
      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '01:00', end: '09:00' },
            productive_hours: { start: '03:00', end: '05:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when sleep and productive ranges are identical', async () => {
      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '08:00', end: '12:00' },
            productive_hours: { start: '08:00', end: '12:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if parseTime receives malformed time string', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: userId });

      await expect(
        service.savePreferences(
          userId,
          {
            sleep_hours: { start: '8:00', end: '12:00' },
            productive_hours: { start: '13:00', end: '17:00' },
          },
          true,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});