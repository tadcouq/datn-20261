import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useRouter } from 'expo-router';
import { EmptyState } from '@/components/ui';

/** Card inbox across Weeks. Draft review (Accept / Edit / Reject) arrives with Card AI. */
export default function CardsScreen() {
  useLanguage();
  const router = useRouter();
  return (
    <EmptyState
      icon="rectangle.stack"
      title={t("Chưa có Card nào")}
      message={t("Card do AI tạo từ ảnh chụp slide sẽ nằm ở đây để bạn duyệt, sửa hoặc bỏ.")}
      action={{ label: t("Mở Môn học"), icon: 'books.vertical', onPress: () => router.push('/(tabs)/courses') }}
    />
  );
}
