import { IPublicClientApplication } from '@azure/msal-browser';
import { loginRequest } from '@/authConfig';

export interface Tokens {
  idToken: string;
  accessToken: string;
}

/**
 * Тихо получает токены для текущего аккаунта.
 * idToken — для нашего backend, accessToken — для Microsoft Graph.
 */
export async function getTokens(instance: IPublicClientApplication): Promise<Tokens> {
  const account = instance.getActiveAccount() || instance.getAllAccounts()[0];
  if (!account) throw new Error('Нет активной сессии');
  const result = await instance.acquireTokenSilent({ ...loginRequest, account });
  return { idToken: result.idToken, accessToken: result.accessToken };
}
