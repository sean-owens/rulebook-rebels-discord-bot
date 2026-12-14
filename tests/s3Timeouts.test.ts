import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { createS3Client, DEFAULT_S3_TIMEOUTS, S3Timeouts } from '../src/utils/db';

// Short limits so a stalled call fails in well under a second here, rather
// than after the production defaults.
const FAST: S3Timeouts = { connectionTimeoutMs: 500, requestTimeoutMs: 200, socketTimeoutMs: 300 };

type StallMode = 'no-response' | 'stall-mid-body' | 'ok';

describe('createS3Client timeouts', () => {
  let server: http.Server;
  let mode: StallMode;
  let endpoint: string;

  beforeEach(async () => {
    server = http.createServer((req, res) => {
      req.resume();
      if (mode === 'no-response') return; // accept the request, never answer
      if (mode === 'stall-mid-body') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '1000' });
        res.write('{"partial":');
        return; // headers sent, body never finishes
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function client() {
    return createS3Client(FAST, {
      region: 'us-east-1',
      endpoint,
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
      maxAttempts: 1,
    });
  }

  it('rejects with a TimeoutError when the server never responds, instead of hanging', async () => {
    mode = 'no-response';
    const started = Date.now();
    await expect(
      client().send(new PutObjectCommand({ Bucket: 'b', Key: 'k.json', Body: '{}' })),
    ).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('rejects when the response body stalls partway through', async () => {
    mode = 'stall-mid-body';
    const started = Date.now();
    await expect(
      (async () => {
        const res = await client().send(new GetObjectCommand({ Bucket: 'b', Key: 'k.json' }));
        return res.Body?.transformToString('utf-8');
      })(),
    ).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('still completes a normal request', async () => {
    mode = 'ok';
    const res = await client().send(new GetObjectCommand({ Bucket: 'b', Key: 'k.json' }));
    expect(await res.Body?.transformToString('utf-8')).toBe('{"ok":true}');
  });

  it('keeps the default socket timeout under the 6s the SDK needs to apply it from the start', () => {
    expect(DEFAULT_S3_TIMEOUTS.socketTimeoutMs).toBeLessThan(6_000);
    expect(DEFAULT_S3_TIMEOUTS.requestTimeoutMs).toBeGreaterThan(0);
    expect(DEFAULT_S3_TIMEOUTS.connectionTimeoutMs).toBeGreaterThan(0);
  });
});
