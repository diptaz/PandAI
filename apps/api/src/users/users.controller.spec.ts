import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: {
    savePreferences: ReturnType<typeof vi.fn>;
    getPreferences: ReturnType<typeof vi.fn>;
  };

  const mockReq = {
    user: { sub: '550e8400-e29b-41d4-a716-446655440000', email: 'user@example.com' },
  } as any;

  const dto = {
    sleep_hours: { start: '23:00', end: '06:00' },
    productive_hours: { start: '08:00', end: '12:00' },
  };

  beforeEach(async () => {
    usersService = {
      savePreferences: vi.fn(),
      getPreferences: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: usersService,
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call getPreferences with authenticated userId', async () => {
    const expected = { statusCode: 200, ...dto };
    usersService.getPreferences.mockResolvedValue(expected);

    const result = await controller.getPreferences(mockReq);

    expect(usersService.getPreferences).toHaveBeenCalledWith(mockReq.user.sub);
    expect(result).toEqual(expected);
  });

  it('should call savePreferences with isCreate=true on POST', async () => {
    const expected = { statusCode: 201, message: 'Preferensi berhasil disimpan' };
    usersService.savePreferences.mockResolvedValue(expected);

    const result = await controller.createPreferences(mockReq, dto);

    expect(usersService.savePreferences).toHaveBeenCalledWith(mockReq.user.sub, dto, true);
    expect(result).toEqual(expected);
  });

  it('should call savePreferences with isCreate=false on PUT', async () => {
    const expected = { statusCode: 200, message: 'Preferensi berhasil diperbarui' };
    usersService.savePreferences.mockResolvedValue(expected);

    const result = await controller.updatePreferences(mockReq, dto);

    expect(usersService.savePreferences).toHaveBeenCalledWith(mockReq.user.sub, dto, false);
    expect(result).toEqual(expected);
  });
});