import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { Role } from '../constants';
import {
  AdjustDto,
  JournalQuery,
  MoveDto,
  OperationsService,
} from './operations.service';

@UseGuards(AuthGuard)
@Controller('operations')
export class OperationsController {
  constructor(private readonly ops: OperationsService) {}

  /** Журнал операций (доступен всем ролям). */
  @Get()
  journal(@Query() q: JournalQuery) {
    return this.ops.journal(q);
  }

  /** Справочники для форм (объекты + позиции). */
  @Get('form-data')
  formData() {
    return this.ops.formData();
  }

  /** Остатки позиции по ячейкам — для выбора источника в перемещении. */
  @Get('stock/:positionId')
  stockOf(@Param('positionId') positionId: string) {
    return this.ops.stockOf(positionId);
  }

  /** Перемещение (Оператор/Администратор). */
  @Post('move')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  move(@Body() dto: MoveDto, @CurrentUser() user: { email: string }) {
    return this.ops.move(dto, user);
  }

  /** Корректировка остатка (Оператор/Администратор). */
  @Post('adjust')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  adjust(@Body() dto: AdjustDto, @CurrentUser() user: { email: string }) {
    return this.ops.adjust(dto, user);
  }

  /** Откат операции (только Администратор). */
  @Post(':id/reverse')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  reverse(@Param('id') id: string, @CurrentUser() user: { email: string }) {
    return this.ops.reverse(id, user);
  }
}
