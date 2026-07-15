import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { TokenService } from './token.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Проверяет Bearer-токен Microsoft и загружает пользователя из БД.
 * Кладёт в request: user (запись из БД) и claims (данные токена).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();

    // РЕЖИМ РАЗРАБОТКИ: если задан DEV_AUTH_EMAIL, вход без Microsoft
    // (используется до настройки Entra ID; в проде переменную НЕ задавать).
    const devEmail = process.env.DEV_AUTH_EMAIL;
    if (devEmail) {
      let user = await this.prisma.user.findUnique({ where: { email: devEmail } });
      if (!user) {
        user = await this.prisma.user.create({
          data: { oid: 'dev-' + devEmail, email: devEmail, name: 'Разработчик (DEV)', role: 'ADMINISTRATOR' },
        });
      }
      req.user = user;
      req.claims = { dev: true };
      return true;
    }

    const header: string = req.headers['authorization'] || '';
    const match = header.match(/^Bearer (.+)$/i);
    if (!match) throw new UnauthorizedException('Требуется вход');

    const claims = await this.tokens.verify(match[1]);
    const oid = claims.oid as string;
    if (!oid) throw new UnauthorizedException('В токене нет идентификатора пользователя');

    const user = await this.prisma.user.findUnique({ where: { oid } });
    if (!user) throw new UnauthorizedException('Пользователь не зарегистрирован. Выполните вход заново.');
    if (user.status !== 'active') throw new ForbiddenException('Учётная запись отключена');

    req.user = user;
    req.claims = claims;
    return true;
  }
}
