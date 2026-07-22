import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { Role } from '../constants';
import { TicketsService } from './tickets.service';

type ReqUser = { id: string; email: string; name: string };

@UseGuards(AuthGuard)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  /** Отправить обращение (ошибка/жалоба) — доступно любому вошедшему. */
  @Post()
  create(@Body() body: { type?: string; message?: string }, @CurrentUser() user: ReqUser) {
    return this.tickets.create(body, user);
  }

  /** Список обращений (только Администратор). */
  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  list() {
    return this.tickets.list();
  }

  /** Счётчики для уведомления администратора. */
  @Get('summary')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  summary() {
    return this.tickets.summary();
  }

  /** Отметить все обращения прочитанными. */
  @Post('mark-read')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  markRead() {
    return this.tickets.markAllRead();
  }

  /** Изменить статус обращения (OPEN/RESOLVED). */
  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  update(@Param('id') id: string, @Body() body: { status?: string }) {
    return this.tickets.update(id, body);
  }
}
