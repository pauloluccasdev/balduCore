import { CyclesController } from './cycles.controller.js';
import { GroupsController } from './groups.controller.js';
import { Module, type DynamicModule } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import { AuthModule } from '../auth/auth.module.js';
import type { IdentityProvider } from '../auth/google-provider.js';
import { TemplatesController } from './templates.controller.js';

@Module({})
export class PlanningModule {
  static register(
    client: PrismaClient,
    config: Config,
    provider?: IdentityProvider,
  ): DynamicModule {
    return {
      module: PlanningModule,
      imports: [AuthModule.register(client, config, provider)],
      controllers: [TemplatesController, GroupsController, CyclesController],
      providers: [{ provide: PrismaClient, useValue: client }],
    };
  }
}
