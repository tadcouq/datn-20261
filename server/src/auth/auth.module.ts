import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenGuard } from './access-token.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [JwtModule.register({}), StorageModule],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard],
  exports: [JwtModule, AccessTokenGuard]
})
export class AuthModule {}
