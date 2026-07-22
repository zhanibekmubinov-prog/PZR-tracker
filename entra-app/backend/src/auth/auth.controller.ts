import { Body, Controller, Get, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService, GraphProfile } from './auth.service';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './current-user.decorator';
import { User } from '@prisma/client';

function clientIp(req: Request): string | undefined {
  const fwd = (req.headers['x-forwarded-for'] as string) || '';
  return fwd.split(',')[0].trim() || req.socket?.remoteAddress || undefined;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * Вызывается фронтендом сразу после входа через Microsoft.
   * Заголовок Authorization: Bearer <ID-токен>, тело — профиль из Graph.
   */
  @Post('login')
  async login(@Req() req: Request, @Body('profile') profile: GraphProfile) {
    const header = (req.headers['authorization'] as string) || '';
    const m = header.match(/^Bearer (.+)$/i);
    if (!m) throw new UnauthorizedException('Отсутствует токен');
    return this.auth.login(m[1], profile || {}, clientIp(req), req.headers['user-agent'] as string);
  }

  /** Текущий пользователь приложения (с ролью из БД). */
  @UseGuards(AuthGuard)
  @Get('me')
  me(@CurrentUser() user: User) {
    return user;
  }

  /** Пользователь редактирует свою должность. */
  @UseGuards(AuthGuard)
  @Patch('me')
  updateMe(@CurrentUser() user: User, @Body() body: { jobTitle?: string | null }) {
    return this.auth.updateOwnProfile(user.id, body);
  }
}
