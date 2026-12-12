import { DynamicModule, Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AssignmentsModule } from './assignments/assignments.module';
import { AuthModule } from './auth/auth.module';
import { Clock, SystemClock } from './common/clock';
import { ComplianceModule } from './compliance/compliance.module';
import { APP_CONFIG, AppConfig } from './config/config';
import { DatabaseModule } from './database/database.module';
import { DriversModule } from './drivers/drivers.module';
import { LetterRulesModule } from './letter-rules/letter-rules.module';
import { LetterTemplatesModule } from './letter-templates/letter-templates.module';
import { LettersModule } from './letters/letters.module';
import { MailModule } from './mail/mail.module';
import { MobileModule } from './mobile/mobile.module';
import { TripsModule } from './trips/trips.module';
import { TrucksModule } from './trucks/trucks.module';

@Global()
@Module({})
class CoreModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: Clock, useClass: SystemClock },
      ],
      exports: [APP_CONFIG, Clock],
    };
  }
}

@Module({})
export class AppModule {
  /** Background jobs (rule schedule, mail outbox) only run when JOBS_ENABLED is not false. */
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.register(config),
        DatabaseModule,
        ...(config.jobsEnabled ? [ScheduleModule.forRoot()] : []),
        AuthModule,
        DriversModule,
        TrucksModule,
        ComplianceModule,
        AssignmentsModule,
        TripsModule,
        MobileModule,
        LetterTemplatesModule,
        LetterRulesModule,
        LettersModule,
        MailModule,
      ],
    };
  }
}
