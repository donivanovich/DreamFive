import { Module } from '@nestjs/common';

import { LeagueChatController } from './league-chat.controller.js';
import { LeagueChatService } from './league-chat.service.js';

@Module({
  controllers: [LeagueChatController],
  providers: [LeagueChatService],
  exports: [LeagueChatService],
})
export class LeagueChatModule {}
