import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { InventoryModule } from './inventory/inventory.module';
import { OperationsModule } from './operations/operations.module';
import { SettingsModule } from './settings/settings.module';
import { HealthModule } from './health/health.module';
import { TicketsModule } from './tickets/tickets.module';
import { UnitsModule } from './units/units.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UsersModule,
    InventoryModule,
    OperationsModule,
    SettingsModule,
    HealthModule,
    TicketsModule,
    UnitsModule,
  ],
})
export class AppModule {}
