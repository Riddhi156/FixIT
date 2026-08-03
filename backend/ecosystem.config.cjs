/**
 * PM2 Ecosystem Configuration for FixIt Production Deployment
 *
 * Usage:
 *   pm2 start ecosystem.config.cjs --env production
 *   pm2 reload ecosystem.config.cjs --env production
 *   pm2 status
 *   pm2 logs
 */
module.exports = {
  apps: [
    {
      name: "fixit-api",
      script: "./dist/index.js",
      instances: "max", // Scale across available CPU cores in cluster mode
      exec_mode: "cluster",
      watch: false,
      max_memory_restart: "500M",
      env_production: {
        NODE_ENV: "production",
      },
      env_development: {
        NODE_ENV: "development",
      },
      // Graceful shutdown handling (API server waits up to 15s before force closing)
      kill_timeout: 16000,
      listen_timeout: 10000,
      error_file: "./logs/api-error.log",
      out_file: "./logs/api-out.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
    },
    {
      name: "fixit-worker",
      script: "./dist/queues/worker.js",
      instances: 1, // Only 1 instance needed by default; concurrency is handled inside worker.ts
      exec_mode: "fork",
      watch: false,
      max_memory_restart: "500M",
      env_production: {
        NODE_ENV: "production",
      },
      env_development: {
        NODE_ENV: "development",
      },
      // Worker graceful shutdown wait (up to 20s in worker.ts)
      kill_timeout: 22000,
      error_file: "./logs/worker-error.log",
      out_file: "./logs/worker-out.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
    },
  ],
};
