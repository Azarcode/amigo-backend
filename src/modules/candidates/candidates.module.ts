import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { UsersModule } from '../users/users.module.js';
import { CandidatesService } from './application/candidates.service.js';
import { CANDIDATE_REPOSITORY } from './domain/repositories/candidate.repository.interface.js';
import { PrismaCandidateRepository } from './infrastructure/prisma-candidate.repository.js';
import { CandidatesController } from './presentation/candidates.controller.js';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [CandidatesController],
  providers: [
    CandidatesService,
    {
      provide: CANDIDATE_REPOSITORY,
      useClass: PrismaCandidateRepository,
    },
  ],
  exports: [CandidatesService, CANDIDATE_REPOSITORY],
})
export class CandidatesModule {}
