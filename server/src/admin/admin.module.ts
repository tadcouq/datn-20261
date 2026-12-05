import { Module } from '@nestjs/common';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { TutorRuntimeModule } from '../ai/tutor-runtime/tutor-runtime.module';
import { AuthModule } from '../auth/auth.module';
import { StatusModule } from '../status/status.module';
import { AdminConsoleController } from './admin-console.controller';
import { AdminActivityService } from './admin-activity.service';
import { AdminConsoleService } from './admin-console.service';
import { AdminGuard } from './admin.guard';
import { AdminDbController } from './db/admin-db.controller';
import { AdminDbService } from './db/admin-db.service';
import { AdminWebController } from './web/admin-web.controller';

@Module({
  imports: [AuthModule, StatusModule, ClaudeAgentModule, TutorRuntimeModule],
  controllers: [AdminConsoleController, AdminDbController, AdminWebController],
  providers: [AdminGuard, AdminConsoleService, AdminActivityService, AdminDbService]
})
export class AdminModule {}
