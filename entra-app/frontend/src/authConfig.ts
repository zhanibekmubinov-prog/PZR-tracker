import { Configuration } from '@azure/msal-browser';

const clientId = process.env.NEXT_PUBLIC_AZURE_CLIENT_ID as string;
const tenantId = process.env.NEXT_PUBLIC_AZURE_TENANT_ID as string;

export const msalConfig: Configuration = {
  auth: {
    clientId,
    // authority с конкретным тенантом = вход только для сотрудников вашей организации
    authority: `https://login.microsoftonline.com/${tenantId}`,
    redirectUri: process.env.NEXT_PUBLIC_REDIRECT_URI || 'http://localhost:3000',
    postLogoutRedirectUri: process.env.NEXT_PUBLIC_REDIRECT_URI || 'http://localhost:3000',
  },
  cache: {
    // localStorage — вход сохраняется между перезапусками браузера,
    // повторно логиниться каждый раз не нужно.
    cacheLocation: 'localStorage',
    storeAuthStateInCookie: false,
  },
};

// Запрашиваемые разрешения: вход + чтение своего профиля из Graph
export const loginRequest = {
  scopes: ['openid', 'profile', 'email', 'User.Read'],
};

export const ALLOWED_DOMAIN = process.env.NEXT_PUBLIC_ALLOWED_DOMAIN || 'cis.kz';
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Учёт оборудования';
export const ACCESS_DENIED_MESSAGE =
  'У вас нет доступа к данной системе. Используйте корпоративную учетную запись компании.';
