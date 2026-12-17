import { Module } from '@nestjs/common';

import { FreeAgentsController } from './free-agents.controller.js';
import { FreeAgentsService } from './free-agents.service.js';

@Module({
  controllers: [FreeAgentsController],
  providers: [FreeAgentsService],
  exports: [FreeAgentsService],
})
export class FreeAgentsModule {}
