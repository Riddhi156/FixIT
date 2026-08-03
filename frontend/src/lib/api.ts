import axios from 'axios';
import { Capacitor } from '@capacitor/core';

/**
 * Automatically determines the appropriate API endpoint base URL.
 * On native Android emulators, localhost/127.0.0.1 loops back to the phone itself.
 * We remap to 10.0.2.2 for Android emulator network communication when in development.
 */
function resolveApiBase(): string {
  const customEnvUrl = import.meta.env.VITE_API_URL;
  if (customEnvUrl !== undefined && customEnvUrl.trim() !== "") {
    return customEnvUrl.trim().replace(/\/+$/, "");
  }

  // Handle native mobile environments via Capacitor
  if (Capacitor.isNativePlatform()) {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      // Android emulator host loopback IP
      return "http://10.0.2.2:5000";
    }
    return "http://localhost:5000";
  }

  // In production web browser builds (served directly by the FixIt Express backend),
  // return empty string so all API calls are relative to the current domain & port.
  if (import.meta.env.PROD) {
    return "";
  }

  // Standard web browser development default
  return "http://localhost:5001";
}

export const API_BASE = resolveApiBase();

/**
 * Standardized axios HTTP client with preconfigured headers, timeout, and error interception.
 */
export const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.response.use(
  response => response,
  error => {
    console.error(`[API Network Error on ${error.config?.url}]:`, error.message);
    return Promise.reject(error);
  }
);
