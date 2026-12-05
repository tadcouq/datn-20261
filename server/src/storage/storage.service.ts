import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { requestBase } from '../common/request-base';
import type { Environment } from '../config/env';
import { mediaQuery } from './media-url';

@Injectable()
export class StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService<Environment, true>) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    const sharedOptions = {
      region: config.get('S3_REGION', { infer: true }),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: config.get('S3_SECRET_KEY', { infer: true })
      }
    };
    this.client = new S3Client({
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      ...sharedOptions
    });
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'private, max-age=31536000, immutable'
    }));
  }

  async get(key: string): Promise<Buffer> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!response.Body) throw new Error(`Object has no body: ${key}`);
    return Buffer.from(await response.Body.transformToByteArray());
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async ping(): Promise<void> {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }

  /** Deletes every object under `prefix` (must end with '/'). Returns the count removed. */
  async deletePrefix(prefix: string): Promise<number> {
    if (!prefix.endsWith('/') || prefix.length < 2) {
      throw new Error(`Refusing to delete unsafe prefix: ${prefix}`);
    }
    let removed = 0;
    let continuationToken: string | undefined;
    do {
      const page = await this.client.send(new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken
      }));
      const keys = (page.Contents ?? [])
        .map((object) => object.Key)
        .filter((key): key is string => Boolean(key));
      if (keys.length > 0) {
        const result = await this.client.send(new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true }
        }));
        if (result.Errors && result.Errors.length > 0) {
          throw new Error(`Failed to delete ${result.Errors.length} object(s) under ${prefix}`);
        }
        removed += keys.length;
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
    return removed;
  }

  /** The object as a stream, for GET /media. */
  async stream(key: string): Promise<{ body: Readable; contentType: string | undefined }> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!response.Body) throw new Error(`Object has no body: ${key}`);
    return { body: response.Body as Readable, contentType: response.ContentType };
  }

  /**
   * A short-lived link to the object through the API (GET /media), on the address the caller used. Outside a
   * request the link is relative to the API prefix; the app resolves it against its own server address.
   */
  async signedGetUrl(key: string): Promise<string> {
    const query = mediaQuery(key, this.config.get('SIGNED_URL_TTL_SECONDS', { infer: true }), this.config.get('JWT_ACCESS_SECRET', { infer: true }));
    return `${requestBase() ?? `/${this.config.get('API_PREFIX', { infer: true })}`}/media?${query}`;
  }
}
