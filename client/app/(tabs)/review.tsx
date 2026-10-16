import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { listDuePhotos, recordReview, type PhotoRecord } from '@/db/photo.repository';
import type { ReviewRating } from '@/domain/review';
import { colors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';

export default function ReviewScreen() {
  const [queue, setQueue] = useState<PhotoRecord[]>([]);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [canReveal, setCanReveal] = useState(false);
  const current = queue[0];

  const load = useCallback(async () => {
    setQueue(await listDuePhotos());
    setConfidence(null);
    setRevealed(false);
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    setCanReveal(false);
    const timer = setTimeout(() => setCanReveal(true), 3000);
    return () => clearTimeout(timer);
  }, [current?.id]);

  async function answer(rating: ReviewRating): Promise<void> {
    if (!current || confidence === null) return;
    await recordReview({ id: Crypto.randomUUID(), photo: current, confidence, rating });
    void refreshReviewReminder().catch(() => undefined);
    setQueue((items) => items.slice(1));
    setConfidence(null);
    setRevealed(false);
  }

  if (!current) {
    return (
      <View style={styles.center}>
        <Text style={styles.doneIcon}>✓</Text>
        <Text style={styles.title}>Đã xử lý hết hôm nay</Text>
        <Text style={styles.description}>Ảnh mới sẽ xuất hiện sau khoảng ôn đầu tiên.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.progress}>Còn {queue.length} thẻ</Text>
      <View style={styles.card}>
        {revealed ? (
          <Image source={{ uri: current.uri }} style={styles.image} resizeMode="contain" />
        ) : (
          <View style={styles.prompt}>
            <Text style={styles.subject}>{current.subjectName}</Text>
            <Text style={styles.description}>{current.note || 'Hãy nhớ lại nội dung trong ảnh.'}</Text>
          </View>
        )}
      </View>

      {!revealed ? (
        <View style={styles.controls}>
          <Text style={styles.label}>Bạn chắc mình nhớ đến mức nào?</Text>
          <View style={styles.confidenceRow}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable
                key={value}
                style={[styles.confidence, confidence === value && styles.confidenceSelected]}
                onPress={() => setConfidence(value)}
              >
                <Text style={confidence === value ? styles.confidenceTextSelected : styles.confidenceText}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={[styles.revealButton, (!canReveal || confidence === null) && styles.disabled]}
            disabled={!canReveal || confidence === null}
            onPress={() => setRevealed(true)}
          >
            <Text style={styles.revealText}>{canReveal ? 'Lật ảnh' : 'Dành 3 giây để nhớ lại…'}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.controls}>
          <Text style={styles.label}>So với điều bạn vừa nhớ lại:</Text>
          <View style={styles.ratingRow}>
            <RatingButton label="Quên" onPress={() => answer('forgot')} />
            <RatingButton label="Mơ hồ" onPress={() => answer('blurred')} />
            <RatingButton label="Nhớ" primary onPress={() => answer('remembered')} />
          </View>
        </View>
      )}
    </View>
  );
}

function RatingButton({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable style={[styles.ratingButton, primary && styles.ratingPrimary]} onPress={onPress}>
      <Text style={[styles.ratingText, primary && styles.ratingTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  confidenceRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  confidence: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  confidenceSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  confidenceText: { color: colors.text, fontWeight: '700' },
  confidenceTextSelected: { color: '#fff', fontWeight: '800' },
  revealButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  revealText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ratingPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  ratingText: { color: colors.text, fontWeight: '700' },
  ratingTextPrimary: { color: '#fff' },
  doneIcon: { color: colors.primary, fontSize: 52, fontWeight: '800' }
});
