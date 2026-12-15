import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  createRoomSchema,
  type CreateRoomInput,
  type RoomListResponse,
  type RoomResponse,
} from '@rootine/shared';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedSession } from '../auth/session.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RoomsService } from './rooms.service';

@Controller('rooms')
@UseGuards(AuthGuard)
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedSession['user']): Promise<RoomListResponse> {
    return { items: await this.rooms.list(user.id) };
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Body(new ZodValidationPipe(createRoomSchema)) body: CreateRoomInput,
  ): Promise<RoomResponse> {
    return { room: await this.rooms.create(user.id, body) };
  }
}
