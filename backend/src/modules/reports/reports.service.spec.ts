import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ReportsService } from './reports.service';

const prisma = {
  listing: { findUnique: jest.fn() },
  store: { findUnique: jest.fn() },
  creatorPost: { findUnique: jest.fn() },
  user: { findFirst: jest.fn() },
  contentReport: { findUnique: jest.fn(), create: jest.fn() },
};

const service = new ReportsService(prisma as never);

const visibleListing = {
  id: 'l-1',
  status: 'PUBLISHED',
  store: {
    status: 'ACTIVE',
    vendor: { userId: 'owner-1', status: 'ACTIVE' },
  },
};

beforeEach(() => jest.clearAllMocks());

describe('ReportsService.create', () => {
  it('creates a report against a published listing', async () => {
    prisma.listing.findUnique.mockResolvedValue(visibleListing);
    prisma.contentReport.findUnique.mockResolvedValue(null);
    prisma.contentReport.create.mockResolvedValue({
      id: 'r-1',
      targetType: 'LISTING',
      targetId: 'l-1',
      reason: 'SPAM',
      status: 'OPEN',
      createdAt: new Date(),
    });

    const res = await service.create('user-2', {
      targetType: 'LISTING' as never,
      targetId: 'l-1',
      reason: 'SPAM' as never,
    });
    expect(res.report.id).toBe('r-1');
    expect(prisma.contentReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reporterId: 'user-2',
          targetType: 'LISTING',
          targetId: 'l-1',
        }),
      }),
    );
  });

  it('404s a listing that is not publicly visible', async () => {
    prisma.listing.findUnique.mockResolvedValue({
      ...visibleListing,
      status: 'DRAFT',
    });
    await expect(
      service.create('user-2', {
        targetType: 'LISTING' as never,
        targetId: 'l-1',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.contentReport.create).not.toHaveBeenCalled();
  });

  it('404s a listing whose vendor is suspended', async () => {
    prisma.listing.findUnique.mockResolvedValue({
      ...visibleListing,
      store: {
        status: 'ACTIVE',
        vendor: { userId: 'owner-1', status: 'SUSPENDED' },
      },
    });
    await expect(
      service.create('user-2', {
        targetType: 'LISTING' as never,
        targetId: 'l-1',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('400s a self-report', async () => {
    prisma.listing.findUnique.mockResolvedValue(visibleListing);
    await expect(
      service.create('owner-1', {
        targetType: 'LISTING' as never,
        targetId: 'l-1',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('409s a duplicate report', async () => {
    prisma.listing.findUnique.mockResolvedValue(visibleListing);
    prisma.contentReport.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(
      service.create('user-2', {
        targetType: 'LISTING' as never,
        targetId: 'l-1',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('maps a P2002 race into the same 409', async () => {
    prisma.listing.findUnique.mockResolvedValue(visibleListing);
    prisma.contentReport.findUnique.mockResolvedValue(null);
    prisma.contentReport.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );
    await expect(
      service.create('user-2', {
        targetType: 'LISTING' as never,
        targetId: 'l-1',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resolves a user target by username (public surfaces expose handles)', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-9',
      deletedAt: null,
      suspendedAt: null,
    });
    prisma.contentReport.findUnique.mockResolvedValue(null);
    prisma.contentReport.create.mockResolvedValue({ id: 'r-2' });

    await service.create('user-2', {
      targetType: 'USER' as never,
      targetId: 'somecreator',
      reason: 'HARASSMENT' as never,
      details: 'abusive replies',
    });
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ id: 'somecreator' }, { username: 'somecreator' }] },
      }),
    );
  });

  it('stores the canonical user id when reporting by username', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-9',
      deletedAt: null,
      suspendedAt: null,
    });
    prisma.contentReport.findUnique.mockResolvedValue(null);
    prisma.contentReport.create.mockResolvedValue({ id: 'r-3' });

    await service.create('user-2', {
      targetType: 'USER' as never,
      targetId: 'somecreator',
      reason: 'SPAM' as never,
    });
    expect(prisma.contentReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ targetId: 'user-9' }),
      }),
    );
  });

  it('404s a deleted user target', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-9',
      deletedAt: new Date(),
      suspendedAt: null,
    });
    await expect(
      service.create('user-2', {
        targetType: 'USER' as never,
        targetId: 'user-9',
        reason: 'SPAM' as never,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
