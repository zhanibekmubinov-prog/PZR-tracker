import { BadRequestException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.user.findMany({ orderBy: { name: 'asc' } });
  }

  async updateUser(id: string, data: { role?: Role; status?: string }) {
    const patch: { role?: Role; status?: string } = {};
    if (data.role) {
      if (!Object.values(Role).includes(data.role)) throw new BadRequestException('Неизвестная роль');
      patch.role = data.role;
    }
    if (data.status) {
      if (!['active', 'disabled'].includes(data.status)) throw new BadRequestException('Неверный статус');
      patch.status = data.status;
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
