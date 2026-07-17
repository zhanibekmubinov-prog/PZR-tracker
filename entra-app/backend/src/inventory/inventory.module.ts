import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { SitesAdminController } from './sites-admin.controller';
import { InventoryService } from './inventory.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [InventoryController, SitesAdminController],
  providers: [InventoryService],
})
export class InventoryModule {}
