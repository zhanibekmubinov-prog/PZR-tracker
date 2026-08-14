import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { Role } from '../constants';
import {
  AddEquipmentDto,
  AdjustDto,
  JournalQuery,
  MoveDto,
  OperationsService,
  RepairTransferDto,
  WellTransferDto,
  WriteoffDto,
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

  /** Спуск/подъём внутри скважины: устье ↔ в скважине (Оператор/Администратор). */
  @Post('well-transfer')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  wellTransfer(@Body() dto: WellTransferDto, @CurrentUser() user: { email: string }) {
    return this.ops.wellTransfer(dto, user);
  }

  /** Создать объект (по умолчанию скважина) (Оператор/Администратор). */
  @Post('site')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  createSite(@Body() body: { name: string; type?: string; districtId?: string | null }) {
    return this.ops.createSite(body.name, body.type, body.districtId);
  }

  /** Отправка в ремонт / возврат из ремонта (Оператор/Администратор). */
  @Post('repair')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  repairTransfer(@Body() dto: RepairTransferDto, @CurrentUser() user: { email: string }) {
    return this.ops.repairTransfer(dto, user);
  }

  /** Списание — единицы уходят из учёта (Оператор/Администратор). */
  @Post('writeoff')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  writeoff(@Body() dto: WriteoffDto, @CurrentUser() user: { email: string }) {
    return this.ops.writeoff(dto, user);
  }

  /** Корректировка остатка (Оператор/Администратор). */
  @Post('adjust')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  adjust(@Body() dto: AdjustDto, @CurrentUser() user: { email: string }) {
    return this.ops.adjust(dto, user);
  }

  /** Добавление оборудования — первичный ввод (только Администратор). */
  @Post('initial')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  addEquipment(@Body() dto: AddEquipmentDto, @CurrentUser() user: { email: string }) {
    return this.ops.addEquipment(dto, user);
  }

  /** Откат операции: Администратор — любую, Оператор — только свою. */
  @Post(':id/reverse')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR, Role.OPERATOR)
  reverse(@Param('id') id: string, @CurrentUser() user: { email: string; role: string }) {
    return this.ops.reverse(id, user);
  }
}
