export const COMPANY = {
  name: 'Vital Care Health',
  email: process.env.COMPANY_EMAIL || 'info@vitalcareh.com',
  phone: process.env.COMPANY_PHONE || '+1 (640) 279-5573',
  domain: 'vitalcareh.com',
  siteUrl: (process.env.APP_URL || 'https://vitalcareh.com').replace(/\/$/, '')
};

export const emailFrom = () => process.env.EMAIL_FROM || `Vital Care Health <${COMPANY.email}>`;

export const integrations = () => ({
  payments: process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET ? 'configured' : (process.env.STRIPE_SECRET_KEY ? 'partial' : 'not_configured'),
  email: process.env.RESEND_API_KEY ? 'configured' : 'not_configured',
  sms: process.env.TWILIO_AUTH_TOKEN ? 'configured' : 'not_configured',
  storage: process.env.S3_BUCKET ? 'configured' : 'not_configured',
  esignature: process.env.ESIGN_API_KEY ? 'configured' : 'not_configured',
  identity: process.env.IDENTITY_API_KEY ? 'configured' : 'not_configured',
  carrier: process.env.CARRIER_API_KEY ? 'configured' : 'not_configured'
});
