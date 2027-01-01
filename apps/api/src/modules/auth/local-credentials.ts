import { randomBytes } from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
import { z } from 'zod';
export const LOCAL_ISSUER = 'urn:balducore:local';
const email = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((value) => value.toLowerCase());
const password = z.string().min(15).max(128);
export const localLoginSchema = z.object({ email, password }).strict();
export const localSetupSchema = localLoginSchema.extend({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .refine((value) => !/[\x00-\x1f\x7f]/.test(value)),
});
export function hashPassword(password: string) {
  return hash(password, {
    type: argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}
export function verifyPassword(encoded: string, password: string) {
  return verify(encoded, password);
}
let dummy: Promise<string> | undefined;
export function dummyPasswordHash() {
  return (dummy ??= hashPassword(randomBytes(32).toString('base64url')));
}
