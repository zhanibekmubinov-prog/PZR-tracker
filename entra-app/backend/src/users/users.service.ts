import { BadRequestException, Injectable } from '@nestjs/common';
import { Role } from '../constants';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.user.findMany({ orderBy: { name: 'asc' } });
  }

  async updateUser(id: string, data: { role?: Role; status?: string; jobTitle?: string | null }) {
    const patch: { role?: Role; status?: string; jobTitle?: string | null } = {};
    if (data.role) {
      if (!Object.values(Role).includes(data.role)) throw new BadRequestException('Неизвестная роль');
      patch.role = data.role;
    }
    if (data.status) {
      if (!['active', 'disabled'].includes(data.status)) throw new BadRequestException('Неверный статус');
      patch.status = data.status;
    }
    if (data.jobTitle !== undefined) {
      patch.jobTitle = typeof data.jobTitle === 'string' ? data.jobTitle.trim() || null : null;
    }
    return this.prisma.user.update({ where: { id }, data: patch });
  }

  loginLogs(limit = 200) {
    return this.prisma.loginLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
