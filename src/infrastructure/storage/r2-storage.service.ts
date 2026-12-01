import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Readable } from 'node:stream';
import {
  IStorageService,
  PresignedDownloadOptions,
  PresignedUploadOptions,
  PresignedUploadResult,
  StorageFile,
  StorageFileMetadata,
  StorageFileStream,
  UploadFileOptions,
  UploadFileResult,
} from './interfaces/storage.interface.js';
import { FileValidator } from './validators/file-validator.js';

@Injectable()
export class R2StorageService implements IStorageService {
  private readonly logger = new Logger(R2StorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;

  constructor(private readonly configService: ConfigService) {
    const accountId =
      this.configService.get<string>('r2.accountId') || process.env.CLOUDFLARE_ACCOUNT_ID || '';
    const accessKeyId =
      this.configService.get<string>('r2.accessKeyId') ||
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID ||
      '';
    const secretAccessKey =
      this.configService.get<string>('r2.secretAccessKey') ||
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY ||
      '';
    this.bucketName =
      this.configService.get<string>('r2.bucketName') ||
      process.env.CLOUDFLARE_R2_BUCKET_NAME ||
      '';
    const endpoint =
      this.configService.get<string>('r2.endpoint') ||
      process.env.CLOUDFLARE_R2_ENDPOINT ||
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');

    if (!accessKeyId || !secretAccessKey || !this.bucketName || !endpoint) {
      this.logger.warn(
        'Cloudflare R2 storage credentials or configuration appear incomplete. Storage operations may fail until verified.',
      );
    }

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  /**
   * Uploads a file buffer, string, or stream directly to Cloudflare R2.
   * Performs validation on file size and MIME type.
   */
  async uploadFile(options: UploadFileOptions): Promise<UploadFileResult> {
    try {
      const key = options.key || FileValidator.generateStorageKey(options.folder, options.fileName);

      let body: Buffer | Uint8Array | Readable | string = options.file;
      let calculatedSize = 0;

      if (Buffer.isBuffer(options.file)) {
        calculatedSize = options.file.length;
        body = options.file;
      } else if (typeof options.file === 'string') {
        body = Buffer.from(options.file);
        calculatedSize = (body as Buffer).length;
      } else if (options.file instanceof Uint8Array) {
        body = Buffer.from(options.file);
        calculatedSize = (body as Buffer).length;
      }

      if (calculatedSize > 0) {
        FileValidator.validateFileSize(calculatedSize, options.maxSizeBytes);
      }

      if (options.contentType) {
        FileValidator.validateMimeType(options.contentType, options.allowedMimeTypes);
      }

      const contentType = options.contentType || 'application/octet-stream';

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
        Metadata: options.metadata,
      });

      const response = await this.s3Client.send(command);

      return {
        key,
        bucket: this.bucketName,
        size: calculatedSize,
        contentType,
        etag: response.ETag,
      };
    } catch (error) {
      this.handleStorageError(
        error,
        `Failed to upload file to R2 with key "${options.key || options.fileName}"`,
      );
    }
  }

  /**
   * Deletes a single file by key from Cloudflare R2.
   */
  async deleteFile(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
    } catch (error) {
      this.handleStorageError(error, `Failed to delete file from R2 with key "${key}"`);
    }
  }

  /**
   * Deletes multiple files in batch by their keys from Cloudflare R2.
   */
  async deleteFiles(keys: string[]): Promise<void> {
    if (!keys || keys.length === 0) {
      return;
    }

    try {
      const command = new DeleteObjectsCommand({
        Bucket: this.bucketName,
        Delete: {
          Objects: keys.map((key) => ({ Key: key })),
        },
      });

      await this.s3Client.send(command);
    } catch (error) {
      this.handleStorageError(error, `Failed to delete multiple files from R2`);
    }
  }

  /**
   * Retrieves a file as a full Buffer alongside its metadata from Cloudflare R2.
   */
  async getFile(key: string): Promise<StorageFile> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);

      if (!response.Body) {
        throw new NotFoundException(`File with key "${key}" has empty body or was not found`);
      }

      const bytes = await response.Body.transformToByteArray();
      const buffer = Buffer.from(bytes);

      return {
        buffer,
        contentType: response.ContentType,
        contentLength: response.ContentLength ?? buffer.length,
        metadata: response.Metadata,
        lastModified: response.LastModified,
        etag: response.ETag,
      };
    } catch (error) {
      this.handleStorageError(error, `Failed to get file from R2 with key "${key}"`);
    }
  }

  /**
   * Retrieves a file stream from Cloudflare R2 for efficient memory streaming.
   */
  async getFileStream(key: string): Promise<StorageFileStream> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);

      if (!response.Body) {
        throw new NotFoundException(`File with key "${key}" was not found`);
      }

      return {
        stream: response.Body as unknown as Readable,
        contentType: response.ContentType,
        contentLength: response.ContentLength,
        metadata: response.Metadata,
        lastModified: response.LastModified,
        etag: response.ETag,
      };
    } catch (error) {
      this.handleStorageError(error, `Failed to get file stream from R2 with key "${key}"`);
    }
  }

  /**
   * Retrieves file metadata without downloading the full object body.
   */
  async getFileMetadata(key: string): Promise<StorageFileMetadata> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);

      return {
        contentType: response.ContentType,
        contentLength: response.ContentLength,
        metadata: response.Metadata,
        lastModified: response.LastModified,
        etag: response.ETag,
      };
    } catch (error) {
      this.handleStorageError(error, `Failed to get metadata from R2 for key "${key}"`);
    }
  }

  /**
   * Checks whether a file exists in the R2 bucket.
   */
  async fileExists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      return true;
    } catch (error: unknown) {
      if (
        (error as { name?: string }).name === 'NotFound' ||
        (error as { name?: string }).name === 'NoSuchKey' ||
        (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404
      ) {
        return false;
      }
      this.logger.error(
        `Error checking file existence in R2 for key "${key}": ${(error as Error).message}`,
      );
      return false;
    }
  }

  /**
   * Generates a presigned URL allowing client-side upload directly to Cloudflare R2.
   * Keeps storage credentials secure on backend while enforcing content type and limits.
   */
  async getPresignedUploadUrl(options: PresignedUploadOptions): Promise<PresignedUploadResult> {
    try {
      FileValidator.validateMimeType(options.contentType, options.allowedMimeTypes);

      if (options.contentLength) {
        FileValidator.validateFileSize(options.contentLength, options.maxSizeBytes);
      }

      const key = options.key || FileValidator.generateStorageKey(options.folder, options.fileName);

      const expiresIn = options.expiresInSeconds ?? 900; // 15 minutes default

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        ContentType: options.contentType,
        ...(options.contentLength ? { ContentLength: options.contentLength } : {}),
        Metadata: options.metadata,
      });

      const uploadUrl = await getSignedUrl(this.s3Client, command, {
        expiresIn,
      });

      return {
        uploadUrl,
        key,
        bucket: this.bucketName,
        expiresIn,
      };
    } catch (error) {
      this.handleStorageError(
        error,
        `Failed to generate presigned upload URL for key "${options.key || options.fileName}"`,
      );
    }
  }

  /**
   * Generates a temporary presigned URL for secure download of private R2 files.
   * Supports optional attachment download filename header.
   */
  async getPresignedDownloadUrl(key: string, options?: PresignedDownloadOptions): Promise<string> {
    try {
      const expiresIn = options?.expiresInSeconds ?? 3600; // 1 hour default

      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        ResponseContentDisposition: options?.downloadFileName
          ? `attachment; filename="${FileValidator.sanitizeFileName(options.downloadFileName)}"`
          : undefined,
      });

      return await getSignedUrl(this.s3Client, command, { expiresIn });
    } catch (error) {
      this.handleStorageError(error, `Failed to generate presigned download URL for key "${key}"`);
    }
  }

  /**
   * Maps AWS SDK / R2 storage exceptions to appropriate NestJS HTTP exceptions.
   */
  private handleStorageError(error: unknown, fallbackMessage: string): never {
    if (error instanceof BadRequestException || error instanceof NotFoundException) {
      throw error;
    }

    const err = error as {
      name?: string;
      message?: string;
      $metadata?: { httpStatusCode?: number };
    };

    this.logger.error(`${fallbackMessage}: ${err?.message || error}`, (error as Error)?.stack);

    if (
      err?.name === 'NoSuchKey' ||
      err?.name === 'NotFound' ||
      err?.$metadata?.httpStatusCode === 404
    ) {
      throw new NotFoundException('The requested file was not found in storage');
    }

    if (err?.name === 'EntityTooLarge' || err?.$metadata?.httpStatusCode === 413) {
      throw new BadRequestException('The file exceeds maximum allowable storage size');
    }

    throw new InternalServerErrorException(fallbackMessage || 'Storage operation failed');
  }
}
