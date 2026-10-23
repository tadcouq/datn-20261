import english from './en.json';

export type Language = 'vi' | 'en';
let language: Language = 'vi';
export function resolveLanguage(value: unknown): Language { return value === 'en' ? 'en' : 'vi'; }
export function getLanguage(): Language { return language; }
export function setLanguageValue(value: Language): void { language = value; }
export function getLocale(): string { return language === 'en' ? 'en-US' : 'vi-VN'; }
/** Vietnamese source messages are stable catalog keys; user data never passes through this function. */
export function t(message: string, values: Record<string, string | number> = {}): string {
  const template = language === 'en' ? (english as Record<string, string>)[message] ?? message : message;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => Object.hasOwn(values, key) ? String(values[key]) : match);
}
