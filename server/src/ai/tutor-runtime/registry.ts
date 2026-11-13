import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_RUNTIME_ID, type TutorRuntime } from './types';

export const TUTOR_RUNTIMES = Symbol('TUTOR_RUNTIMES');

/** Every tutor runtime this server knows; the default one is a host setting (`ServerSetting.tutorRuntime`). */
@Injectable()
export class TutorRuntimeRegistry {
  constructor(
    @Inject(TUTOR_RUNTIMES) private readonly runtimes: TutorRuntime[],
    private readonly prisma: PrismaService
  ) {}

  get(id: string): TutorRuntime | undefined {
    return this.runtimes.find((runtime) => runtime.id === id);
  }

  all(): TutorRuntime[] {
    return [...this.runtimes];
  }

  /** The stored default, or Claude when it is unknown or switched off. */
  async active(): Promise<TutorRuntime> {
    const setting = await this.prisma.serverSetting.findUnique({ where: { id: 1 } });
    const chosen = setting ? this.get(setting.tutorRuntime) : undefined;
    if (chosen?.enabled()) return chosen;
    const fallback = this.get(DEFAULT_RUNTIME_ID);
    if (!fallback) throw new Error(`Runtime ${DEFAULT_RUNTIME_ID} chưa được đăng ký.`);
    return fallback;
  }
}
