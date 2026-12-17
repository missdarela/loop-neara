import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';

import { EmailVerificationService } from './email-verification.service';

/**
 * EmailVerificationService tests — token lifecycle: issue (hashed at
 * rest, single-use, expiring, invalidated on reissue), confirm, resend.
 */

const prisma = {
  user: {
    findUnique: jest.fn(),
    updateMany: jest.fn(),
  },
  emailVerificationToken: {
    deleteMany: jest.fn(),
    create: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};
const mail = {
  emailConfigured: false,
  sendAccountVerificationEmail: jest.fn().mockResolvedValue(undefined),
};
const configService = {
  get: jest.fn((key: string) =>
    key === 'nodeEnv' ? 'development' : 'http://localhost:3000',
  ),
};

const service = new EmailVerificationService(
  prisma as never,
  mail as never,
  configService as never,
);

const USER = {
  id: 'user-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  deletedAt: null,
};

function hash(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

beforeEach(() => {
  jest.clearAllMocks();
  mail.emailConfigured = false;
  prisma.user.findUnique.mockResolvedValue(USER);
  prisma.$transaction.mockImplementation(
    async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  );
});

describe('issueForUser', () => {
  it('stores only the SHA-256 hash and emails a /verify-email link', async () => {
    const issued = await service.issueForUser('user-1');

    const created = prisma.emailVerificationToken.create.mock.calls[0][0]
      .data;
    expect(created.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(created.tokenHash).not.toBe(issued.devToken);
    expect(created.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const mailArg = mail.sendAccountVerificationEmail.mock.calls[0][0];
    expect(mailArg.to).toBe('ada@example.com');
    expect(mailArg.verifyUrl).toContain('/verify-email?token=');
    expect(mailArg.verifyUrl).toContain(issued.devToken);
  });

  it('invalidates pending tokens before issuing a new one', async () => {
    await service.issueForUser('user-1');
    expect(prisma.emailVerificationToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', verifiedAt: null },
    });
  });

  it('returns no devToken when Resend is configured', async () => {
    mail.emailConfigured = true;
    const issued = await service.issueForUser('user-1');
    expect(issued.devToken).toBeNull();
  });

  it('rolls back the token when delivery fails', async () => {
    mail.sendAccountVerificationEmail.mockRejectedValueOnce(
      new BadGatewayException('send failed'),
    );
    await expect(service.issueForUser('user-1')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expect(prisma.emailVerificationToken.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        tokenHash: expect.any(String),
        verifiedAt: null,
      },
    });
  });

  it('rejects deleted/missing users', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...USER, deletedAt: new Date() });
    await expect(service.issueForUser('user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('confirm', () => {
  const RAW = 'a'.repeat(64);

  it('marks the token used, stamps emailVerifiedAt and burns other tokens', async () => {
    prisma.emailVerificationToken.findFirst.mockResolvedValue({
      id: 'tok-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000),
      verifiedAt: null,
    });

    await expect(service.confirm(RAW)).resolves.toEqual({ verified: true });

    // Lookup is by hash, single-use (verifiedAt: null filter).
    expect(prisma.emailVerificationToken.findFirst).toHaveBeenCalledWith({
      where: { tokenHash: hash(RAW), verifiedAt: null },
    });
    expect(prisma.emailVerificationToken.update).toHaveBeenCalledWith({
      where: { id: 'tok-1' },
      data: { verifiedAt: expect.any(Date) },
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'user-1', emailVerifiedAt: null },
      data: { emailVerifiedAt: expect.any(Date) },
    });
  });

  it('rejects unknown tokens with a generic 400', async () => {
    prisma.emailVerificationToken.findFirst.mockResolvedValue(null);
    await expect(service.confirm('nope')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects expired tokens', async () => {
    prisma.emailVerificationToken.findFirst.mockResolvedValue({
      id: 'tok-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() - 1000),
      verifiedAt: null,
    });
    await expect(service.confirm(RAW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects reused tokens (verifiedAt set → not found)', async () => {
    // findFirst filters verifiedAt: null, so a used token simply misses.
    prisma.emailVerificationToken.findFirst.mockResolvedValue(null);
    await expect(service.confirm(RAW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('resend', () => {
  it('issues a new token for unverified users', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...USER,
      emailVerifiedAt: null,
    });
    const result = await service.resend('user-1');
    expect(result.status).toBe('sent');
    expect(result.devToken).toBeTruthy();
    expect(mail.sendAccountVerificationEmail).toHaveBeenCalled();
  });

  it('reports already-verified without sending', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...USER,
      emailVerifiedAt: new Date(),
    });
    const result = await service.resend('user-1');
    expect(result).toEqual({
      status: 'already-verified',
      devToken: null,
    });
    expect(mail.sendAccountVerificationEmail).not.toHaveBeenCalled();
  });
});
