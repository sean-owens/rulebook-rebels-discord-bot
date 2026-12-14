import fs from 'fs';
import path from 'path';
import {
  S3Client,
  S3ClientConfig,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';

const BUCKET = process.env.AWS_S3_BUCKET_NAME;

// The AWS SDK's defaults have no request timeout at all, so a stalled bucket
// connection used to leave the awaiting caller hanging forever with nothing
// logged. On 2026-12-14 that froze every slash command (see
// trackCommandUsage) and the hourly challenge save in production. With these
// limits a stuck call fails with a TimeoutError the caller can log instead.
export interface S3Timeouts {
  // Time allowed to open the TCP/TLS connection.
  connectionTimeoutMs: number;
  // Time from sending the request until response headers arrive.
  requestTimeoutMs: number;
  // Longest silence allowed on the socket, which also covers the response
  // body. Must stay under 6000: the SDK only applies a socket timeout from
  // the start of the request when it's below 6s, and defers it otherwise.
  socketTimeoutMs: number;
}

export const DEFAULT_S3_TIMEOUTS: S3Timeouts = {
  connectionTimeoutMs: 3_000,
  requestTimeoutMs: 5_000,
  socketTimeoutMs: 5_000,
};

export function createS3Client(
  timeouts: S3Timeouts = DEFAULT_S3_TIMEOUTS,
  overrides: Partial<S3ClientConfig> = {},
): S3Client {
  return new S3Client({
    region: process.env.AWS_DEFAULT_REGION,
    endpoint: process.env.AWS_ENDPOINT_URL,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
    requestHandler: {
      connectionTimeout: timeouts.connectionTimeoutMs,
      requestTimeout: timeouts.requestTimeoutMs,
      socketTimeout: timeouts.socketTimeoutMs,
      // Without this, an exceeded requestTimeout only logs a warning and the
      // request keeps waiting.
      throwOnRequestTimeout: true,
    },
    ...overrides,
  });
}

// One client for the life of the process. Each S3Client owns its own
// keep-alive connection pool, and this used to build a new client for every
// storage call, opening fresh connections each time and leaving idle ones
// behind for the server to close.
let sharedS3Client: S3Client | undefined;

function s3Client(): S3Client {
  sharedS3Client ??= createS3Client();
  return sharedS3Client;
}

function dataDir(): string {
  return path.join(process.cwd(), 'data');
}

function ensureDataDir(): void {
  const dir = dataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function isNotFoundError(err: unknown): boolean {
  const name = (err as { name?: string })?.name;
  return name === 'NoSuchKey' || name === 'NotFound';
}

// In-memory cache of raw file content, keyed by a namespace (S3 bucket, or the
// local data dir path) plus filename, so it can't collide across environments
// or — critically for tests — across different tmpdir-backed data dirs in the
// same process. Caches the *source of truth* (raw content, or "confirmed
// absent"), not a caller's resolved fallback, since different call sites for
// the same file could in principle pass different fallbacks.
//
// Safe only for a single running instance: Railway currently runs this service
// at numReplicas: 1 (see project_railway_deploy memory). If that ever changes,
// this cache would need to move to something shared (e.g. invalidation via a
// pub/sub channel) or be removed, since one instance's writes wouldn't
// invalidate another instance's cache.
const NOT_FOUND = Symbol('not-found');
const fileCache = new Map<string, string | typeof NOT_FOUND>();

function cacheKey(filename: string): string {
  return `${BUCKET ?? dataDir()}::${filename}`;
}

export async function readText(filename: string, fallback: string): Promise<string> {
  const key = cacheKey(filename);
  const cached = fileCache.get(key);
  if (cached !== undefined) {
    return cached === NOT_FOUND ? fallback : cached;
  }

  if (BUCKET) {
    try {
      const response = await s3Client().send(
        new GetObjectCommand({ Bucket: BUCKET, Key: filename }),
      );
      const body = (await response.Body?.transformToString('utf-8')) ?? '';
      fileCache.set(key, body);
      return body || fallback;
    } catch (err) {
      if (isNotFoundError(err)) {
        fileCache.set(key, NOT_FOUND);
        return fallback;
      }
      throw err;
    }
  }

  ensureDataDir();
  const file = path.join(dataDir(), filename);
  if (!fs.existsSync(file)) {
    fileCache.set(key, NOT_FOUND);
    return fallback;
  }
  const content = fs.readFileSync(file, 'utf-8');
  fileCache.set(key, content);
  return content;
}

export async function writeText(
  filename: string,
  content: string,
  contentType = 'text/plain',
): Promise<void> {
  if (BUCKET) {
    await s3Client().send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: filename,
        Body: content,
        ContentType: contentType,
      }),
    );
    fileCache.set(cacheKey(filename), content);
    return;
  }

  ensureDataDir();
  fs.writeFileSync(path.join(dataDir(), filename), content);
  fileCache.set(cacheKey(filename), content);
}

// Binary counterparts of readText/writeText, for files that aren't JSON (e.g. a
// guild's flyer logo — see src/flyer/flyerAssets.ts). Same S3-or-local-disk
// split and the same single-instance caching caveat as fileCache above.
const binaryCache = new Map<string, Buffer | typeof NOT_FOUND>();

export async function readBinary(filename: string): Promise<Buffer | null> {
  const key = cacheKey(filename);
  const cached = binaryCache.get(key);
  if (cached !== undefined) return cached === NOT_FOUND ? null : cached;

  if (BUCKET) {
    try {
      const response = await s3Client().send(new GetObjectCommand({ Bucket: BUCKET, Key: filename }));
      const bytes = await response.Body?.transformToByteArray();
      const data = bytes ? Buffer.from(bytes) : null;
      binaryCache.set(key, data ?? NOT_FOUND);
      return data;
    } catch (err) {
      if (isNotFoundError(err)) {
        binaryCache.set(key, NOT_FOUND);
        return null;
      }
      throw err;
    }
  }

  const file = path.join(dataDir(), filename);
  if (!fs.existsSync(file)) {
    binaryCache.set(key, NOT_FOUND);
    return null;
  }
  const data = fs.readFileSync(file);
  binaryCache.set(key, data);
  return data;
}

export async function writeBinary(filename: string, data: Buffer, contentType: string): Promise<void> {
  if (BUCKET) {
    await s3Client().send(
      new PutObjectCommand({ Bucket: BUCKET, Key: filename, Body: data, ContentType: contentType }),
    );
  } else {
    const file = path.join(dataDir(), filename);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  binaryCache.set(cacheKey(filename), data);
}

export async function deleteBinary(filename: string): Promise<void> {
  if (BUCKET) {
    await s3Client().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: filename }));
  } else {
    fs.rmSync(path.join(dataDir(), filename), { force: true });
  }
  binaryCache.set(cacheKey(filename), NOT_FOUND);
}

// Exposed for tests that need a clean slate between runs sharing a process.
export function clearReadCache(): void {
  fileCache.clear();
  binaryCache.clear();
}

export async function readJson<T>(filename: string, fallback: T): Promise<T> {
  const body = await readText(filename, '');
  return body ? (JSON.parse(body) as T) : fallback;
}

export async function writeJson<T>(filename: string, data: T): Promise<void> {
  await writeText(filename, JSON.stringify(data, null, 2), 'application/json');
}
