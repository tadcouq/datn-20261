import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { SaveAiProviderDto, TestAiProviderDto } from './ai-provider.dto';
import { AiProviderService } from './ai-provider.service';

@Controller('me/ai-provider')
@UseGuards(AccessTokenGuard)
export class AiProviderController {
  constructor(private readonly aiProvider: AiProviderService) {}

  @Get()
  get(@CurrentUser() user: Express.Request['user']) {
    return this.aiProvider.get(user.id);
  }

  @Put()
  save(@CurrentUser() user: Express.Request['user'], @Body() input: SaveAiProviderDto) {
    return this.aiProvider.save(user.id, input, { email: user.email });
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: Express.Request['user']): Promise<void> {
    await this.aiProvider.remove(user.id);
  }

  // Each test spends the user's provider quota; keep it slow.
  @Post('test')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  test(@CurrentUser() user: Express.Request['user'], @Body() input: TestAiProviderDto) {
    return this.aiProvider.test(user.id, input);
  }
}
