import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { UPLOAD_DIR } from './db.js';

export class HttpError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}
export const fail = (status, message, fields) => { throw new HttpError(status, message, fields); };

/* Field rules: { type: 'text'|'int'|'bool'|'email'|'phone'|'date'|'enum', required, max, min, values, nullable } */
export function validate(input, rules, { partial = false } = {}) {
  const out = {}, errors = {};
  for (const [key, r] of Object.entries(rules)) {
    let v = input?.[key];
    if (v === undefined && partial) continue;
    if (typeof v === 'string') v = v.trim();
    if (v === undefined || v === null || v === '') {
      if (r.required) errors[key] = 'This field is required';
      else out[key] = r.type === 'int' ? (r.nullable ? null : 0) : r.type === 'bool' ? 0 : '';
      continue;
    }
    if (r.type === 'int') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < (r.min ?? 0) || n > (r.max ?? 10_000_000)) errors[key] = `Enter a whole number from ${r.min ?? 0} to ${r.max ?? 10_000_000}`;
      else out[key] = n;
    } else if (r.type === 'bool') {
      out[key] = [true, 1, '1', 'true', 'on'].includes(v) ? 1 : 0;
    } else {
      if (typeof v !== 'string') { errors[key] = 'Invalid value'; continue; }
      if (v.length > (r.max ?? 200)) errors[key] = `Maximum ${r.max ?? 200} characters`;
      else if (r.min && v.length < r.min) errors[key] = `At least ${r.min} characters`;
      else if (r.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[key] = 'Enter a valid email address';
      else if (r.type === 'phone' && !/^[6-9]\d{9}$/.test(v)) errors[key] = 'Enter a 10-digit Indian mobile number';
      else if (r.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) errors[key] = 'Enter a valid date';
      else if (r.type === 'enum' && !r.values.includes(v)) errors[key] = 'Choose a listed option';
      else out[key] = v;
    }
  }
  if (Object.keys(errors).length) fail(400, 'Please check the highlighted fields', errors);
  return out;
}

export const code = (prefix) => `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } });

// The file type is decided from the bytes, never from the client's name or MIME type. SVG is refused.
export function saveImage(file) {
  if (!file) return null;
  const b = file.buffer;
  const ext = b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png'
    : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
    : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;
  if (!ext) fail(400, 'Upload a PNG, JPG or WEBP image', { image: 'Unsupported file type' });
  const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), b);
  return `/uploads/${name}`;
}
