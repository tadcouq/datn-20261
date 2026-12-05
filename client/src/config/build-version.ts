import Constants from 'expo-constants';

/** Build label from app.config.js: year.month.day.commit, or "dev" when the commit was unknown at build time. */
export const BUILD_VERSION: string = (Constants.expoConfig?.extra?.buildVersion as string | undefined) ?? 'dev';
