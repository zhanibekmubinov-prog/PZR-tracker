import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { Role } from '../constants';
import { UsersService } from './users.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

// Раздел «Пользователи» и журнал входов — только для администратора.
@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.ADMINISTRATOR)
@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users')
  list() {
    return this.users.list();
  }

  @Patch('users/:id')
  update(
    @Param('id') id: string,
    @Body() body: { role?: Role; status?: string; jobTitle?: string | null },
  ) {
    return this.users.updateUser(id, body);
  }

  @Get('login-logs')
  logs() {
    return this.users.loginLogs();
  }
}
