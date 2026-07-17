import { Body, Controller, Delete, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../constants';

// Управление объектами — только Администратор.
@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.ADMINISTRATOR)
@Controller('sites')
export class SitesAdminController {
  constructor(private readonly inventory: InventoryService) {}

  @Post()
  create(@Body() body: { name: string; type?: string; district?: string }) {
    return this.inventory.createSiteFull(body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: { name?: string; type?: string; district?: string }) {
    return this.inventory.updateSite(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.inventory.deleteSite(id);
  }
}
