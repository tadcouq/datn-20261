import { Module } from '@nestjs/common';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { AuthModule } from '../auth/auth.module';
import { StatusModule } from '../status/status.module';
import { AdminConsoleController } from './admin-console.controller';
import { AdminConsoleService } from './admin-console.service';
import { AdminGuard } from './admin.guard';
import { AdminWebController } from './web/admin-web.controller';

@Module({
  imports: [AuthModule, StatusModule, ClaudeAgentModule],
  controllers: [AdminConsoleController, AdminWebController],
  providers: [AdminGuard, AdminConsoleService]
})
export class AdminModule {}
