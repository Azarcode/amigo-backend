import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { appConfig, databaseConfig, r2Config, validate } from './config/index.js';
import { IdempotencyInterceptor } from './common/index.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CandidatesModule } from './modules/candidates/candidates.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { CompaniesModule } from './modules/companies/companies.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { EducationModule } from './modules/education/education.module.js';
import { LeadsModule } from './modules/leads/leads.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { SystemModule } from './modules/system/system.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, r2Config],
      validate,
    }),
    PrismaModule,
    StorageModule,
    AuthModule,
    UsersModule,
    LeadsModule,
    StudentsModule,
    CandidatesModule,
    CompaniesModule,
    EducationModule,
    DocumentsModule,
    ChatModule,
    SystemModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
