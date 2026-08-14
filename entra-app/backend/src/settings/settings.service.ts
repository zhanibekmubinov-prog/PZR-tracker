import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// Ключи и значения по умолчанию (совпадают с seed).
export const DEFAULT_SETTINGS: Record<string, string> = {
  'threshold.defectNkt': '50',
  'threshold.repairNkt': '50',
  'threshold.repairPackers': '20',
  'threshold.repairAgrp': '10',
  'session.idleMinutes': '30',
  // Лимит рейсов (спусков в скважину) до обязательного обслуживания
  'tripLimit.PACKER': '10',
  'tripLimit.AGRP': '8',
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Все настройки как объект ключ→значение (с подстановкой значений по умолчанию). */
  async getAll(): Promise<Record<string, string>> {
    const rows = await this.prisma.appSetting.findMany();
    const map: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) map[r.key] = r.value;
    return map;
  }

  /** Обновить набор настроек (upsert по каждому ключу). */
  async update(entries: Record<string, unknown>): Promise<Record<string, string>> {
    for (const [key, value] of Object.entries(entries || {})) {
      const val = String(value ?? '');
      await this.prisma.appSetting.upsert({
        where: { key },
        update: { value: val },
        create: { key, value: val },
      });
    }
    return this.getAll();
  }
}
