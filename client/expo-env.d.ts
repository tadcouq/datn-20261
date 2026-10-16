/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_API_BASE_URL?: string;
    EXPO_PUBLIC_APP_ENV?: 'development' | 'test' | 'production';
    EXPO_PUBLIC_ENABLE_SOCIAL?: 'true' | 'false';
    EXPO_PUBLIC_ENABLE_AI?: 'true' | 'false';
  }
}
