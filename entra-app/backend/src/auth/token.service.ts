import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';

/**
 * Проверка токена, выданного Microsoft Entra ID (OpenID Connect).
 * Подпись проверяется по публичным ключам тенанта (JWKS),
 * плюс проверяются издатель (issuer) и получатель (audience = наш Client ID).
 */
@Injectable()
export class TokenService {
  private readonly tenant = process.env.AZURE_TENANT_ID as string;
  private readonly clientId = process.env.AZURE_CLIENT_ID as string;
  private readonly jwks = createRemoteJWKSet(
    new URL(`https://login.microsoftonline.com/${this.tenant}/discovery/v2.0/keys`),
  );

  async verify(token: string): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: `https://login.microsoftonline.com/${this.tenant}/v2.0`,
        audience: this.clientId,
      });
      return payload;
    } catch (e) {
      throw new UnauthorizedException('Недействительный токен Microsoft');
    }
  }
}
