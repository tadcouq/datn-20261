import { DataState } from '@/components/DataState';
import { useLocalResource } from '@/components/useLocalResource';
import { Alert } from '@/platform/alert';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { listDuePhotos, recordReview, type PhotoRecord } from '@/db/photo.repository';
import type { ReviewRating } from '@/domain/review';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';

export default function ReviewScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { data: queue, setData: setQueue, loading, error, reload } = useLocalResource<PhotoRecord[]>(listDuePhotos, []);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [canReveal, setCanReveal] = useState(false);
  const current = queue[0];

  useFocusEffect(useCallback(() => {
    setConfidence(null);
    setRevealed(false);
  }, []));

  useEffect(() => {
    setCanReveal(false);
    const timer = setTimeout(() => setCanReveal(true), 3000);
    return () => clearTimeout(timer);
  }, [current?.id]);

  async function answer(rating: ReviewRating): Promise<void> {
    if (!current || confidence === null || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await recordReview({ id: Crypto.randomUUID(), photo: current, confidence, rating });
      void refreshReviewReminder().catch(() => undefined);
      setQueue((items) => items.filter((item) => item.id !== current.id));
      setConfidence(null);
      setRevealed(false);
    } catch {
      Alert.alert(t("Chưa lưu được lượt ôn"), t("Vui lòng thử lại."));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  if (loading || error) return <DataState loading={loading} message={t("Không đọc được lịch ôn cục bộ.")} onRetry={() => void reload()} />;

  if (!current) {
    return (
      <View style={styles.center}>
        <Text style={styles.doneIcon}>✓</Text>
        <Text style={styles.title}>{t("Đã xử lý hết hôm nay")}</Text>
        <Text style={styles.description}>{t("Ảnh mới sẽ xuất hiện sau khoảng ôn đầu tiên.")}</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.progress}>{t("Còn {0} thẻ", { 0: queue.length })}</Text>
      <View style={styles.card}>
        {revealed ? (
          <Image source={{ uri: current.uri }} style={styles.image} resizeMode="contain" />
        ) : (
          <View style={styles.prompt}>
            <Text style={styles.subject}>{current.subjectName}</Text>
            <Text style={styles.description}>{current.note || t("Hãy nhớ lại nội dung trong ảnh.")}</Text>
          </View>
        )}
      </View>

      {!revealed ? (
        <View style={styles.controls}>
          <Text style={styles.label}>{t("Bạn chắc mình nhớ đến mức nào?")}</Text>
          <View style={styles.confidenceRow}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Mức tự tin {0} trên 5", { 0: value })}
                accessibilityState={{ selected: confidence === value }}
                key={value}
                style={[styles.confidence, confidence === value && styles.confidenceSelected]}
                onPress={() => setConfidence(value)}
              >
                <Text style={confidence === value ? styles.confidenceTextSelected : styles.confidenceText}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canReveal || confidence === null }}
            style={[styles.revealButton, (!canReveal || confidence === null) && styles.disabled]}
            disabled={!canReveal || confidence === null}
            onPress={() => setRevealed(true)}
          >
            <Text style={styles.revealText}>{canReveal ? t("Lật ảnh") : t("Dành 3 giây để nhớ lại…")}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.controls}>
          <Text style={styles.label}>{t("So với điều bạn vừa nhớ lại:")}</Text>
          <View style={styles.ratingRow}>
            <RatingButton disabled={busy} label={t("Quên")} onPress={() => answer('forgot')} />
            <RatingButton disabled={busy} label={t("Mơ hồ")} onPress={() => answer('blurred')} />
            <RatingButton disabled={busy} label={t("Nhớ")} primary onPress={() => answer('remembered')} />
          </View>
        </View>
      )}
    </View>
  );
}

function RatingButton({ label, onPress, primary = false, disabled = false }: { disabled?: boolean; label: string; onPress: () => void; primary?: boolean }) {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} style={[styles.ratingButton, disabled && styles.disabled, primary && styles.ratingPrimary]} onPress={onPress}>
      <Text style={[styles.ratingText, primary && styles.ratingTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 14, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 32, backgroundColor: colors.background },
  progress: { color: colors.muted, textAlign: 'center', fontWeight: '600' },
  card: { flex: 1, overflow: 'hidden', borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  prompt: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28 },
  image: { flex: 1, width: '100%' },
  controls: { gap: 12 },
  title: { color: colors.text, fontSize: 23, fontWeight: '800', textAlign: 'center' },
  subject: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  description: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  label: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  confidenceRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  confidence: { minWidth: 48, minHeight: 48, padding: 8, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  confidenceSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  confidenceText: { color: colors.text, fontWeight: '700' },
  confidenceTextSelected: { color: colors.onPrimary, fontWeight: '800' },
  revealButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  revealText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ratingPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  ratingText: { color: colors.text, fontWeight: '700' },
  ratingTextPrimary: { color: colors.onPrimary },
  doneIcon: { color: colors.primary, fontSize: 52, fontWeight: '800' }
});
