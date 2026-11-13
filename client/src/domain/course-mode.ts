import type { CourseMode } from '@/api/courses';
import { t } from '@/i18n/core';

/** Order and copy of the mode picker; the mode cannot be changed after creation. */
export const MODES: readonly { mode: CourseMode; label: string; description: string }[] = [
  { mode: 'FULL', label: 'Đầy đủ', description: 'Chia theo tuần, thêm slide, chụp ảnh gắn slide, tạo thẻ và học với gia sư.' },
  { mode: 'PHOTO_NOTES', label: 'Ảnh chụp phụ trợ', description: 'Chụp vở hoặc bảng; thẻ và gia sư dựa trên chữ trong ảnh. Không có tuần hay slide.' },
  { mode: 'TUTOR_FREE', label: 'Gia sư tự do', description: 'Chỉ học với gia sư AI theo mục tiêu bạn gõ. Không tài liệu, ảnh hay thẻ.' }
];

export function courseModeLabel(mode: CourseMode): string {
  return t(MODES.find((item) => item.mode === mode)?.label ?? 'Đầy đủ');
}
