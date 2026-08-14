import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { Role } from '../constants';
import { UnitsService } from './units.service';

@UseGuards(AuthGuard)
@Controller('units')
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  /** Список единиц с инвентарными номерами (доступно всем ролям). */
  @Get()
  list(@Query('category') category?: string) {
    return this.units.list(category);
  }

  /** Единицы, достигшие лимита рейсов. */
  @Get('over-limit')
  overLimit() {
    return this.units.overLimit();
  }

  /** Перемещение внутри объекта: в скважину или на устье (Оператор/Администратор). */
  @Post(':id/move')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  move(
    @Param('id') id: string,
    @Body() body: { target: string },
    @CurrentUser() user: { email: string },
  ) {
    return this.units.move(id, body?.target, user);
  }

  /** Перемещение выбранных единиц на другой объект (Оператор/Администратор). */
  @Post('move-to-site')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  moveToSite(
    @Body() body: { unitIds: string[]; toSiteId: string; comment?: string },
    @CurrentUser() user: { email: string },
  ) {
    return this.units.moveToSite(body?.unitIds, body?.toSiteId, user, body?.comment);
  }

  /** Сброс счётчика рейсов после обслуживания (только Администратор). */
  @Post(':id/reset-trips')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  resetTrips(@Param('id') id: string) {
    return this.units.resetTrips(id);
  }
}
