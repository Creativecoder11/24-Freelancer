import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Global so notifications, deposits, support and auth can all inject MailService. */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
