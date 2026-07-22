import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { id: string; email: string; name: string };

/** Обращения пользователей: ошибки (BUG) и жалобы (COMPLAINT). */
@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  create(data: { type?: string; message?: string }, actor: Actor) {
    const type = (data.type || '').toUpperCase();
    if (!['BUG', 'COMPLAINT'].includes(type)) throw new BadRequestException('Неверный тип обращения');
    const message = (data.message || '').trim();
    if (!message) throw new BadRequestException('Опишите проблему или жалобу');
    if (message.length > 4000) throw new BadRequestException('Слишком длинное сообщение (макс. 4000)');
    return this.prisma.ticket.create({
      data: { type, message, userId: actor.id, userEmail: actor.email, userName: actor.name },
    });
  }

  list() {
    return this.prisma.ticket.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  }

  /** Счётчики для колокольчика администратора. */
  async summary() {
    const [unread, open] = await Promise.all([
      this.prisma.ticket.count({ where: { readByAdmin: false } }),
      this.prisma.ticket.count({ where: { status: 'OPEN' } }),
    ]);
    return { unread, open };
  }

  async markAllRead() {
    await this.prisma.ticket.updateMany({
      where: { readByAdmin: false },
      data: { readByAdmin: true },
    });
    return { ok: true };
  }

  update(id: string, data: { status?: string }) {
    const patch: { status?: string; resolvedAt?: Date | null } = {};
    if (data.status) {
      if (!['OPEN', 'RESOLVED'].includes(data.status))
        throw new BadRequestException('Неверный статус');
      patch.status = data.status;
      patch.resolvedAt = data.status === 'RESOLVED' ? new Date() : null;
    }
    return this.prisma.ticket.update({ where: { id }, data: patch });
  }
}
