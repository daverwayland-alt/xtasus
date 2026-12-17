const required = [
  'DATABASE_URL',
  'NEON_AUTH_BASE_URL',
  'NEON_AUTH_COOKIE_SECRET',
  'NEON_REALTIME_URL',
  'NEON_REALTIME_SECRET',
  'NEON_BRANCH_ID',
  'NEON_FUNCTION_HOST_SUFFIX',
  'XTASIS_BACKUP_SECRET',
  'AWS_ENDPOINT_URL_S3',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_REGION',
];

const missing = required.filter(key => !process.env[key]?.trim());

// Vercel cancels the build on exit code 0 and continues on exit code 1.
if (missing.length) console.log('Neon deployment skipped. Missing variables:', missing.join(', '));
else console.log('Neon deployment configuration is present.');
process.exitCode = missing.length ? 0 : 1;
