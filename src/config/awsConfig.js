// src/config/awsConfig.js
const rawApiUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

export const AWS_APP_CONFIG = {
  apiBaseUrl: rawApiUrl.replace(/\/+$/, ''),
  awsRegion: import.meta.env.VITE_AWS_REGION || 'ap-south-1',
  dbClusterIdentifier: import.meta.env.VITE_AWS_DB_CLUSTER || 'database-1',
  dbEngine: 'aurora-postgresql',
  defaultRegion: import.meta.env.VITE_DEFAULT_REGION || 'IN',
};