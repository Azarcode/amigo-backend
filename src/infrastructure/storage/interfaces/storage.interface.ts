import type { Readable } from 'node:stream';

export interface UploadFileOptions {
  file: Buffer | Uint8Array | Readable | string;
  key?: string;
  fileName?: string;
  folder?: string;
  contentType?: string;
  metadata?: Record<string, string>;
  maxSizeBytes?: number;
  allowedMimeTypes?: string[];
}

export interface UploadFileResult {
  key: string;
  bucket: string;
  size: number;
  contentType: string;
  etag?: string;
}

export interface PresignedUploadOptions {
  key?: string;
  fileName?: string;
  folder?: string;
  contentType: string;
  contentLength?: number;
  maxSizeBytes?: number;
  allowedMimeTypes?: string[];
  expiresInSeconds?: number;
  metadata?: Record<string, string>;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  key: string;
  bucket: string;
  expiresIn: number;
}

export interface PresignedDownloadOptions {
  expiresInSeconds?: number;
  downloadFileName?: string;
}

export interface StorageFile {
  buffer: Buffer;
  contentType?: string;
  contentLength?: number;
  metadata?: Record<string, string>;
  lastModified?: Date;
  etag?: string;
}

export interface StorageFileStream {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
  metadata?: Record<string, string>;
  lastModified?: Date;
  etag?: string;
}

export interface StorageFileMetadata {
  contentType?: string;
  contentLength?: number;
  metadata?: Record<string, string>;
  lastModified?: Date;
  etag?: string;
}

export interface IStorageService {
  uploadFile(options: UploadFileOptions): Promise<UploadFileResult>;
  deleteFile(key: string): Promise<void>;
  deleteFiles(keys: string[]): Promise<void>;
  getFile(key: string): Promise<StorageFile>;
  getFileStream(key: string): Promise<StorageFileStream>;
  getFileMetadata(key: string): Promise<StorageFileMetadata>;
  fileExists(key: string): Promise<boolean>;
  getPresignedUploadUrl(options: PresignedUploadOptions): Promise<PresignedUploadResult>;
  getPresignedDownloadUrl(key: string, options?: PresignedDownloadOptions): Promise<string>;
}

export const STORAGE_SERVICE = Symbol('IStorageService');
