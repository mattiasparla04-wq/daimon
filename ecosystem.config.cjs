module.exports = {
  apps: [
    {
      name: 'daimon',
      script: 'src/index.js',
      node_args: '--experimental-vm-modules',
      env: {
        NODE_ENV: 'production',
      },
      // Auto-restart on crash
      autorestart: true,
      max_restarts: 50,
      restart_delay: 5000,
      // Log rotation
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      error_file: './logs/daimon-error.log',
      out_file: './logs/daimon-out.log',
      merge_logs: true,
      max_size: '50M',
      retain: 5,
      // Memory guard
      max_memory_restart: '512M',
    },
  ],
};
