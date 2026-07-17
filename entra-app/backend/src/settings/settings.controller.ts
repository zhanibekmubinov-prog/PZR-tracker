import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../constants';
import { SettingsService } from './settings.service';

@UseGuards(AuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Чтение настроек — любой аутентифицированный пользователь. */
  @Get()
  getAll() {
    return this.settings.getAll();
  }

  /** Изменение настроек — только Администратор. */
  @Patch()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  update(@Body() body: Record<string, unknown>) {
    // допускаем как {settings:{...}}, так и прямой объект
    const entries = (body && (body as any).settings) || body;
    return this.settings.update(entries as Record<string, unknown>);
  }
}
