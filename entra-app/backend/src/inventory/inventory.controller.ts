import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { AuthGuard } from '../auth/auth.guard';

// Чтение данных доступно всем аутентифицированным ролям (в т.ч. Viewer).
@UseGuards(AuthGuard)
@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('dashboard')
  dashboard() {
    return this.inventory.dashboard();
  }

  @Get('sites')
  sites() {
    return this.inventory.sites();
  }

  @Get('sites/:id')
  siteDetail(@Param('id') id: string) {
    return this.inventory.siteDetail(id);
  }

  @Get('districts')
  districts() {
    return this.inventory.listDistricts();
  }

  @Get('positions')
  positions() {
    return this.inventory.positions();
  }

  @Get('summary')
  summary() {
    return this.inventory.summary();
  }

  @Get('report/objects')
  objectsReport() {
    return this.inventory.objectsReport();
  }

  @Get('positions/:id/card')
  card(@Param('id') id: string) {
    return this.inventory.card(id);
  }
}
