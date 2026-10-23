import { refreshReviewWidget } from '../widgets/publish';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getSetting, setSetting } from '../db/settings.repository';
import { getLanguage, t, resolveLanguage, setLanguageValue, type Language } from './core';
import { refreshReviewReminder } from '../reminders/review-reminder';

interface LanguageContextValue { language: Language; setLanguage: (language: Language) => Promise<void> }
const LanguageContext = createContext<LanguageContextValue | null>(null);
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState<Language>(getLanguage);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void getSetting('language').then((stored) => {
      const value = resolveLanguage(stored);
      setLanguageValue(value);
      updateLanguage(value);
    }).catch(() => undefined).finally(() => setReady(true));
  }, []);
  async function setLanguage(value: Language) {
    await setSetting('language', value);
    setLanguageValue(value);
    updateLanguage(value);
    void refreshReviewWidget().catch(() => undefined);
    // Recreate pending local notifications in the selected language.
    try { await refreshReviewReminder(); }
    catch { throw new Error(t('Đã lưu ngôn ngữ nhưng chưa cập nhật được thông báo. Hãy lưu lại lịch ôn để thử lại.')); }
  }
  return <LanguageContext.Provider value={{ language, setLanguage }}>{ready ? children : null}</LanguageContext.Provider>;
}
export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('Missing LanguageProvider');
  return value;
}
