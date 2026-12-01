import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { BadRequestException } from '@nestjs/common';

export const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const COMMON_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
];

export const COMMON_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
];

export class FileValidator {
  /**
   * Validates file size in bytes against the maximum allowed limit.
   */
  static validateFileSize(sizeInBytes: number, maxSizeBytes?: number): void {
    const limit = maxSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;

    if (sizeInBytes <= 0) {
      throw new BadRequestException('File is empty (0 bytes)');
    }

    if (sizeInBytes > limit) {
      const limitMb = (limit / (1024 * 1024)).toFixed(2);
      const actualMb = (sizeInBytes / (1024 * 1024)).toFixed(2);
      throw new BadRequestException(
        `File size (${actualMb} MB) exceeds maximum allowed size of ${limitMb} MB`,
      );
    }
  }

  /**
   * Validates MIME type against allowed list.
   */
  static validateMimeType(mimeType: string, allowedMimeTypes?: string[]): void {
    if (!mimeType || typeof mimeType !== 'string') {
      throw new BadRequestException('Content-Type / MIME type must be provided');
    }

    if (!allowedMimeTypes || allowedMimeTypes.length === 0) {
      return;
    }

    const normalizedMime = mimeType.toLowerCase().trim();
    const isAllowed = allowedMimeTypes.some((allowed) => {
      const normalizedAllowed = allowed.toLowerCase().trim();
      if (normalizedAllowed.endsWith('/*')) {
        const prefix = normalizedAllowed.slice(0, -2);
        return normalizedMime.startsWith(prefix);
      }
      return normalizedMime === normalizedAllowed;
    });

    if (!isAllowed) {
      throw new BadRequestException(
        `File type "${mimeType}" is not allowed. Allowed types: ${allowedMimeTypes.join(', ')}`,
      );
    }
  }

  /**
   * Cleans filename to remove unsafe characters and path traversal.
   */
  static sanitizeFileName(fileName: string): string {
    const base = fileName
      .replace(/^.*[\\/]/, '') // remove directory paths
      .replace(/[^\w.-]/g, '_'); // replace non-alphanumeric except dot and dash
    return base || 'unnamed-file';
  }

  /**
   * Generates a unique, collision-resistant storage key.
   */
  static generateStorageKey(folder?: string, originalFileName?: string): string {
    const uuid = randomUUID();
    const extension = originalFileName ? extname(originalFileName).toLowerCase() : '';
    const cleanBaseName = originalFileName
      ? this.sanitizeFileName(originalFileName).replace(extension, '')
      : 'file';

    const uniqueName = `${Date.now()}-${uuid.slice(0, 8)}-${cleanBaseName}${extension}`;

    if (!folder) {
      return uniqueName;
    }

    const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
    return `${cleanFolder}/${uniqueName}`;
  }
}
