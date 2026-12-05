export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',
  // Transactional email (Resend). Without RESEND_API_KEY, email delivery
  // is unavailable in production; development falls back to returning
  // verification tokens in API responses.
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  mailFrom: process.env.MAIL_FROM ?? 'onboarding@resend.dev',
  mailFromName: process.env.MAIL_FROM_NAME ?? 'FYND',
});
