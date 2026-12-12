import { Module } from '@nestjs/common';
import { MailOutboxService } from './mail-outbox.service';
import { MailTransport, SmtpMailTransport } from './mail-transport';

@Module({
  providers: [MailOutboxService, { provide: MailTransport, useClass: SmtpMailTransport }],
  exports: [MailOutboxService, MailTransport],
})
export class MailModule {}
