import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '../constants';
import { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';

export interface GraphProfile {
  name?: string;
  email?: string;
  jobTitle?: string | null;
  department?: string | null;
  photo?: string | null; // data:image/...;base64,...
}

const ACCESS_DENIED_MESSAGE =
  'У вас нет доступа к данной системе. Используйте корпоративную учетную запись компании.';

function parseUserAgent(ua = ''): { browser: string; device: string } {
  let browser = 'Неизвестно';
  if (/Edg\//.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\//.test(ua)) browser = 'Opera';
  else if (/YaBrowser/.test(ua)) browser = 'Yandex';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  let device = 'Desktop';
  if (/Mobile|Android|iPhone/.test(ua)) device = 'Mobile';
  else if (/iPad|Tablet/.test(ua)) device = 'Tablet';
  return { browser, device };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async login(rawToken: string, profile: GraphProfile, ip?: string, ua?: string) {
    const claims = await this.tokens.verify(rawToken);
    const oid = claims.oid as string;
    const email = (
      (claims.preferred_username as string) ||
      (claims.email as string) ||
      (claims as any).upn ||
      profile.email ||
      ''
    ).toLowerCase();
    const name = profile.name || (claims.name as string) || email;
    const { browser, device } = parseUserAgent(ua);
    const allowedDomain = (process.env.ALLOWED_EMAIL_DOMAIN || 'cis.kz').toLowerCase();

    // Ограничение доступа: только корпоративный домен
    if (!email.endsWith('@' + allowedDomain)) {
      await this.prisma.loginLog.create({
        data: {
          email: email || 'неизвестно',
          success: false,
          reason: 'Домен почты не разрешён',
          ip,
          userAgent: ua,
          browser,
          device,
        },
      });
      throw new ForbiddenException(ACCESS_DENIED_MESSAGE);
    }

    // Первый вошедший становится администратором (bootstrap), остальные — Viewer
    const isFirstUser = (await this.prisma.user.count()) === 0;

    const user = await this.prisma.user.upsert({
      where: { oid },
      create: {
        oid,
        email,
        name,
        jobTitle: profile.jobTitle ?? null,
        department: profile.department ?? null,
        photoBase64: profile.photo ?? null,
        role: isFirstUser ? Role.ADMINISTRATOR : Role.VIEWER,
        lastLoginAt: new Date(),
      },
      update: {
        // синхронизация профиля из Microsoft Graph при каждом входе.
        // jobTitle НЕ трогаем — им управляют в приложении (профиль/раздел «Пользователи»).
        email,
        name,
        department: profile.department ?? null,
        photoBase64: profile.photo ?? undefined, // не затираем, если фото не пришло
        lastLoginAt: new Date(),
      },
    });

    await this.prisma.loginLog.create({
      data: {
        userId: user.id,
        email,
        success: true,
        ip,
        userAgent: ua,
        browser,
        device,
      },
    });

    return user;
  }

  /** Пользователь редактирует собственную должность. */
  async updateOwnProfile(userId: string, data: { jobTitle?: string | null }) {
    const jobTitle = typeof data.jobTitle === 'string' ? data.jobTitle.trim() || null : undefined;
    return this.prisma.user.update({
      where: { id: userId },
      data: { jobTitle },
    });
  }
}
