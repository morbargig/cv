import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { decodePdfDocument, isOwner, PDF_LIMIT, PDF_VERSIONS, validatePdf } from '../src/pdf';
const { mergeRules } = createRequire(import.meta.url)('../scripts/merge-firebase-rules.cjs');
const fragment = JSON.parse(readFileSync('firebase/cv.rules.fragment.json', 'utf8'));
const owner = { email: 'morbargig@gmail.com', emailVerified: true, providerData: [{ providerId: 'google.com' }] };

test('only the verified owner with a linked Google identity is accepted', () => {
  expect(isOwner(owner)).toBe(true);
  for (const user of [null, { ...owner, email: 'other@gmail.com' }, { ...owner, emailVerified: false }, { ...owner, providerData: [{ providerId: 'password' }] }]) expect(isOwner(user)).toBe(false);
});
test('PDF validation rejects renamed non-PDF content and oversized files', () => {
  expect(() => validatePdf(new TextEncoder().encode('<html>fake.pdf</html>'))).toThrow();
  expect(() => validatePdf(new Uint8Array(PDF_LIMIT + 1))).toThrow();
  expect(() => validatePdf(new TextEncoder().encode('%PDF-1.7\n'))).not.toThrow();
  expect(PDF_VERSIONS.map(v => v.id)).toEqual(['english', 'hebrew', 'linkedin']);
});
test('remote decoding rejects malformed and oversized data before display', () => {
  for (const value of [null, {}, { content: 123 }, { content: 'JVBERi0<script>' }, { content: 'aGVsbG8=' }, { content: 'A'.repeat(4 * Math.ceil(PDF_LIMIT / 3) + 4) }]) expect(() => decodePdfDocument(value)).toThrow();
  const bytes = Buffer.alloc(PDF_LIMIT, 32); bytes.write('%PDF-1.7\n');
  expect(decodePdfDocument({ content: bytes.toString('base64') }).length).toBe(PDF_LIMIT);
});
test('rule merging preserves unrelated rules and does not mutate its input', () => {
  const existing = { rules: { '.read': false, '.write': false, CV: { '.read': true }, unrelated: { '.write': 'auth != null' } } };
  const next = mergeRules(existing, fragment);
  expect(next.rules.unrelated).toEqual(existing.rules.unrelated);
  expect(next.rules.CV).toEqual(existing.rules.CV);
  expect(existing.rules).not.toHaveProperty('publicCv');
});
test('exact and overlapping wildcard write grants require explicit review', () => {
  for (const rules of [{ '.write': true }, { '.write': 'auth != null' }, { publicCv: { '.write': true } }, { $app: { '.write': true } }, { publicCv: { $version: { '.write': true } } }, { publicCv: { v1: { files: { $slot: { '.write': true } } } } }]) expect(() => mergeRules({ rules }, fragment)).toThrow(/requires review/);
});
