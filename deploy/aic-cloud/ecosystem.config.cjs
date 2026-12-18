/**
 * MAGIZH SMART CHIT — AIC CLOUD PM2 Ecosystem Configuration (Alternative to systemd)
 * Usage: pm2 start deploy/aic-cloud/ecosystem.config.cjs --env production
 */
module.exports = {
  apps: [
    {
      name: 'magizh-smart-chit-api',
      cwd: '/opt/magizh-smart-chit/server',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      kill_timeout: 15000,
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
