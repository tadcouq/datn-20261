import { Module } from '@nestjs/common';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { AuthModule } from '../auth/auth.module';
import { StatusModule } from '../status/status.module';
import { StorageModule } from '../storage/storage.module';
import { AdminConsoleController } from './admin-console.controller';
import { AdminConsoleService } from './admin-console.service';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AdminWebController } from './web/admin-web.controller';

@Module({
  imports: [AuthModule, StorageModule, StatusModule, ClaudeAgentModule],
  controllers: [AdminController, AdminConsoleController, AdminWebController],
  providers: [AdminGuard, AdminService, AdminConsoleService]
})
export class AdminModule {}
