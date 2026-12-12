import { Module } from '@nestjs/common';
import { LetterRulesController } from './letter-rules.controller';
import { LetterRulesService } from './letter-rules.service';
import { RuleEvaluationService } from './rule-evaluation.service';
import { RuleSchedulerService } from './rule-scheduler.service';

@Module({
  controllers: [LetterRulesController],
  providers: [LetterRulesService, RuleEvaluationService, RuleSchedulerService],
  exports: [RuleSchedulerService, RuleEvaluationService],
})
export class LetterRulesModule {}
