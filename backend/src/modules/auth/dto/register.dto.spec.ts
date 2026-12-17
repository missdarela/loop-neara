import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './register.dto';

/**
 * RegisterDto.ageConfirmed — the 18+ declaration must be literally
 * `true`. This is the server-side enforcement point: a request that
 * bypasses the frontend checkbox fails ValidationPipe before the
 * service ever runs.
 */
function dtoFor(body: Record<string, unknown>) {
  return plainToInstance(RegisterDto, {
    email: 'ada@example.com',
    username: 'ada_l',
    password: 'password123',
    firstName: 'Ada',
    lastName: 'Lovelace',
    ...body,
  });
}

describe('RegisterDto — 18+ age declaration', () => {
  it('accepts ageConfirmed: true', async () => {
    const errors = await validate(dtoFor({ ageConfirmed: true }));
    expect(errors).toHaveLength(0);
  });

  it('rejects a missing ageConfirmed', async () => {
    const errors = await validate(dtoFor({}));
    expect(errors.some((e) => e.property === 'ageConfirmed')).toBe(true);
  });

  it('rejects ageConfirmed: false', async () => {
    const errors = await validate(dtoFor({ ageConfirmed: false }));
    expect(errors.some((e) => e.property === 'ageConfirmed')).toBe(true);
  });

  it('rejects a truthy non-boolean (string "true")', async () => {
    const errors = await validate(dtoFor({ ageConfirmed: 'true' }));
    expect(errors.some((e) => e.property === 'ageConfirmed')).toBe(true);
  });
});
