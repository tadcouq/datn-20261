import { Body, Controller, Delete, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { DeleteAccountDto, LoginDto, RefreshDto, RegisterDto } from './auth.dto';
import { AccessTokenGuard } from './access-token.guard';
import { CurrentUser } from './current-user.decorator';
import { AuthService } from './auth.service';
import type { AuthTokens } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() input: RegisterDto): Promise<AuthTokens> {
    return this.auth.register(input);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() input: LoginDto): Promise<AuthTokens> {
    return this.auth.login(input);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() input: RefreshDto): Promise<AuthTokens> {
    return this.auth.refresh(input.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Body() input: RefreshDto): Promise<{ revoked: true }> {
    return this.auth.logout(input.refreshToken);
  }

  @Delete('account')
  @UseGuards(AccessTokenGuard)
  deleteAccount(
    @CurrentUser() user: Express.Request['user'],
    @Body() input: DeleteAccountDto
  ): Promise<{ deleted: true }> {
    return this.auth.deleteAccount(user.id, input.password);
  }
}
