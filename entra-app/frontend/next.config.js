/** @type {import('next').NextConfig} */
const BACKEND = process.env.BACKEND_INTERNAL_URL || 'http://localhost:4000';
const nextConfig = {
  reactStrictMode: false, // избегаем двойного запуска редиректа MSAL в dev
  // Прокси API через тот же origin, что и фронтенд: браузер обращается к /api,
  // Next перенаправляет на backend. Позволяет отдать приложение по одному
  // публичному адресу (туннель) без CORS и без второго туннеля на backend.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${BACKEND}/api/:path*` }];
  },
};
module.exports = nextConfig;
