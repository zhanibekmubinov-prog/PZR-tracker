/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false, // избегаем двойного запуска редиректа MSAL в dev
};
module.exports = nextConfig;
