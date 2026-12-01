import { Global, Module } from '@nestjs/common';
import { STORAGE_SERVICE } from './interfaces/storage.interface.js';
import { R2StorageService } from './r2-storage.service.js';

@Global()
@Module({
  providers: [
    R2StorageService,
    {
      provide: STORAGE_SERVICE,
      useExisting: R2StorageService,
    },
  ],
  exports: [R2StorageService, STORAGE_SERVICE],
})
export class StorageModule {}
