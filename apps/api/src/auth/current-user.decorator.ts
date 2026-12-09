import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from './auth.guard';
import type { AuthenticatedSession } from './session.service';

/** The logged-in user. Only valid on routes protected by AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedSession['user'] =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().auth.user,
);
