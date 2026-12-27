import { BusinessController } from '../garmin-connections/business.controller.js';
import { BusinessRegistration } from '../garmin-connections/business-registration.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';
import { Module, type DynamicModule } from '@nestjs/common';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import type { IdentityProvider } from '../auth/google-provider.js';
import { AuthModule } from '../auth/auth.module.js';
import {
  InvitationsController,
  PublicInvitationsController,
} from './invitations.controller.js';
import {
  EmailInvitationController,
  EmailInvitations,
} from './email-invitations.js';
import { InvitationsService } from './invitations.service.js';
@Module({})
export class InvitationsModule {
  static register(
    client: PrismaClient,
    config: Config,
    provider?: IdentityProvider,
    queue?: IntegrationQueue,
  ): DynamicModule {
    // Verificação fictícia nunca é disponibilizada com identidades Google ou em produção.
    const demo =
      config.AUTH_MODE === 'demo' && config.NODE_ENV !== 'production';
    const email =
      config.AUTH_MODE !== 'demo' && config.EMAIL_PROVIDER === 'lucx-relay';
    return {
      module: InvitationsModule,
      imports:
        demo || email ? [AuthModule.register(client, config, provider)] : [],
      controllers: demo
        ? [InvitationsController, PublicInvitationsController]
        : email
          ? [
              EmailInvitationController,
              ...(config.GARMIN_BUSINESS_CLIENT_ID ? [BusinessController] : []),
            ]
          : [],
      providers: demo
        ? [
            {
              provide: InvitationsService,
              useValue: new InvitationsService(client, config, queue),
            },
          ]
        : email
          ? [
              {
                provide: EmailInvitations,
                useValue: new EmailInvitations(
                  client,
                  config,
                  undefined,
                  queue,
                ),
              },
              ...(config.GARMIN_BUSINESS_CLIENT_ID
                ? [
                    {
                      provide: BusinessRegistration,
                      useValue: new BusinessRegistration(client, config),
                    },
                  ]
                : []),
            ]
          : [],
    };
  }
}
