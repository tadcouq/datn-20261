import { DataState } from '@/components/DataState';
import { Icon } from '@/components/ui';
import { SlideViewer, type SlideView } from '@/components/SlideViewer';
import { getSlideImageUrl } from '@/api/slides';
import { createTutorSession } from '@/api/tutor';
import { useLocalResource } from '@/components/useLocalResource';
import { Alert } from '@/platform/alert';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useRouter } from 'expo-router';
import { getProgressSnapshot, listDuePhotos, recordReview, type PhotoRecord } from '@/db/photo.repository';
import type { CachedCard } from '@/domain/card-review';
import type { ReviewRating } from '@/domain/review';
import { afterAnswer } from '@/domain/review-session';
import { listCachedCards, listDueCachedCards, recordCardReview, syncCardReviews } from '@/queue/card-review-sync';
import { courseOptions, examSummary, type CourseOption } from '@/domain/exam';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';
import { refreshReviewReminder } from '@/reminders/review-reminder';

/** `practice`: not recorded, schedule unchanged (a forgotten card again, or reviewing ahead with `ahead`). */
type ReviewItem =
  | { kind: 'card'; id: string; card: CachedCard; practice?: boolean; ahead?: boolean }
  | { kind: 'photo'; id: string; photo: PhotoRecord; practice?: boolean; ahead?: boolean };

const SESSION_SIZE = 10;

/**
 * Accepted Cards first, then Photo v1, at most 10 per session. Both are read from the device so a session works
 * offline. With a course chosen, only that course's due cards (Photo v1 has no course).
 */
async function readQueue(courseId: string | null): Promise<ReviewItem[]> {
  const [cards, photos] = await Promise.all([
    listDueCachedCards(undefined, SESSION_SIZE, courseId ?? undefined),
    courseId ? Promise.resolve([]) : listDuePhotos(undefined, SESSION_SIZE)
  ]);
  return [
    ...cards.map((card): ReviewItem => ({ kind: 'card', id: `card:${card.id}`, card })),
    ...photos.map((photo): ReviewItem => ({ kind: 'photo', id: `photo:${photo.id}`, photo }))
  ].slice(0, SESSION_SIZE);
}

export default function ReviewScreen() {
  useLanguage();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [courseId, setCourseId] = useState<string | null>(null);
  const read = useCallback(() => readQueue(courseId), [courseId]);
  const { data: queue, setData: setQueue, loading, error, reload } = useLocalResource<ReviewItem[]>(read, []);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [courseCards, setCourseCards] = useState<CachedCard[]>([]);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [canReveal, setCanReveal] = useState(false);
  // Due items left after a session of 10 (D-08); null while counting.
  const [remaining, setRemaining] = useState<number | null>(null);
  const [viewing, setViewing] = useState<SlideView | null>(null);
  const [startingTutor, setStartingTutor] = useState(false);
  const router = useRouter();

  /** "Học lại với gia sư": a lesson in the card's week whose goal is the card. */
  async function relearn(card: CachedCard): Promise<void> {
    setStartingTutor(true);
    try {
      const session = await createTutorSession(card.weekId, t('Học lại: {0}', { 0: card.front }).slice(0, 500));
      router.push({ pathname: '/tutor/[sessionId]', params: { sessionId: session.id } });
    } catch (cause) {
      Alert.alert(t('Không bắt đầu được buổi học'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setStartingTutor(false);
    }
  }
  const current = queue[0];
  const practice = current?.practice === true;

  useEffect(() => {
    if (loading || current) return;
    setRemaining(null);
    const count = courseId
      ? listDueCachedCards(undefined, 10_000, courseId).then((cards) => cards.length)
      : getProgressSnapshot().then((snapshot) => snapshot.dueCount);
    void count.then(setRemaining, () => setRemaining(0));
  }, [loading, current, courseId]);

  // Course chips and the exam line come from the cache, so they work offline; refreshed with the queue.
  useEffect(() => {
    if (loading) return;
    void listCachedCards().then((cards) => {
      setCourses(courseOptions(cards));
      setCourseCards(courseId ? cards.filter((card) => card.courseId === courseId) : []);
    }).catch(() => undefined);
  }, [loading, courseId]);

  /** Exam practice: the course's next cards before they are due, as practice (not recorded). */
  async function reviewAhead(): Promise<void> {
    if (!courseId) return;
    const upcoming = (await listCachedCards(courseId)).slice(0, SESSION_SIZE);
    setQueue(upcoming.map((card): ReviewItem => ({ kind: 'card', id: `ahead:${card.id}`, card, practice: true, ahead: true })));
  }

  const queueEmpty = useRef(true);
  queueEmpty.current = queue.length === 0;

  useFocusEffect(useCallback(() => {
    setConfidence(null);
    setRevealed(false);
    // Push offline reviews and pull newly accepted cards; only refill an empty queue so the
    // card being answered never changes under the user.
    void syncCardReviews()
      .then(() => { if (queueEmpty.current) void reload(); })
      .catch(() => undefined);
  }, [reload]));

  useEffect(() => {
    setCanReveal(false);
    const timer = setTimeout(() => setCanReveal(true), 3000);
    return () => clearTimeout(timer);
  }, [current?.id]);

  async function answer(rating: ReviewRating): Promise<void> {
    if (!current || (confidence === null && !current.practice) || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      if (current.practice) {
        // Practice only: the first answer already set the schedule.
      } else if (current.kind === 'card') {
        await recordCardReview({ card: current.card, confidence: confidence!, rating, deviceEventId: Crypto.randomUUID() });
        void syncCardReviews().catch(() => undefined);
      } else {
        await recordReview({ id: Crypto.randomUUID(), photo: current.photo, confidence: confidence!, rating });
      }
      void refreshReviewReminder().catch(() => undefined);
      setQueue((items) => items[0]?.id === current.id ? afterAnswer(items, rating) : items);
      setConfidence(null);
      setRevealed(false);
    } catch {
      Alert.alert(t("Chưa lưu được lượt ôn"), t("Vui lòng thử lại."));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function openSource(card: CachedCard): Promise<void> {
    if (!card.slideId) return;
    try {
      const { url } = await getSlideImageUrl(card.slideId);
      setViewing({ uri: url, caption: `${card.courseTitle} · ${card.weekTitle}` });
    } catch {
      Alert.alert(t('Chưa mở được slide'), t('Cần kết nối với máy chủ để xem slide nguồn.'));
    }
  }

  if (loading || error) return <DataState loading={loading} message={t("Không đọc được lịch ôn cục bộ.")} onRetry={() => void reload()} />;

  if (!current && remaining === null) return <DataState loading message="" onRetry={() => void reload()} />;

  const selected = courses.find((course) => course.id === courseId) ?? null;
  const exam = selected?.examDate ? examSummary(courseCards, selected.examDate) : null;
  const header = courses.length ? <View style={styles.filters}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {[{ id: null, title: t('Tất cả') }, ...courses].map((course) => <Pressable
        key={course.id ?? 'all'}
        accessibilityRole="button"
        accessibilityState={{ selected: course.id === courseId }}
        onPress={() => setCourseId(course.id)}
        style={[styles.chip, course.id === courseId && styles.chipSelected]}
      >
        <Text style={course.id === courseId ? styles.chipTextSelected : styles.chipText}>{course.title}</Text>
      </Pressable>)}
    </ScrollView>
    {exam ? <Text style={styles.examLine}>{exam.daysLeft >= 0
      ? t('Thi {0} · còn {1} ngày · {2}/{3} thẻ chưa vững', { 0: selected!.examDate!.split('-').reverse().join('/'), 1: exam.daysLeft, 2: exam.shaky, 3: exam.total })
      : t('Ngày thi {0} đã qua', { 0: selected!.examDate!.split('-').reverse().join('/') })}</Text> : null}
  </View> : null;
  const aheadButton = courseId && courseCards.length ? <Pressable accessibilityRole="button" style={styles.relearnButton} onPress={() => void reviewAhead()}>
    <Text style={styles.relearnText}>{t('Ôn trước hạn để luyện thi')}</Text>
  </Pressable> : null;

  if (!current && remaining) {
    return (
      <View style={styles.fill}>{header}<View style={styles.center}>
        <Icon name="checkmark.circle.fill" size={56} color={colors.primary} />
        <Text style={styles.title}>{t("Xong một lượt ôn")}</Text>
        <Text style={styles.description}>{t("Còn {0} thẻ đến hạn. Nghỉ một chút hoặc ôn tiếp.", { 0: remaining })}</Text>
        <Pressable accessibilityRole="button" style={[styles.revealButton, styles.continueButton]} onPress={() => void reload()}>
          <Text style={styles.revealText}>{t("Ôn tiếp")}</Text>
        </Pressable>
      </View></View>
    );
  }

  if (!current) {
    return (
      <View style={styles.fill}>{header}<View style={styles.center}>
        <Icon name="checkmark.circle.fill" size={56} color={colors.primary} />
        <Text style={styles.title}>{courseId ? t("Môn này không còn thẻ đến hạn") : t("Đã xử lý hết hôm nay")}</Text>
        <Text style={styles.description}>{t("Thẻ đã duyệt và ảnh mới sẽ xuất hiện sau khoảng ôn đầu tiên.")}</Text>
        {aheadButton}
      </View></View>
    );
  }

  return (
    <View style={styles.screen}>
      {header}
      <Text style={styles.progress}>{current.ahead
        ? t("Ôn trước hạn · không tính vào lịch ôn")
        : practice ? t("Luyện lại thẻ vừa quên · không tính vào lịch ôn") : t("Còn {0} thẻ", { 0: queue.length })}</Text>
      <View style={styles.card}>
        {current.kind === 'card' ? (
          <ScrollView contentContainerStyle={styles.prompt}>
            <Text style={styles.eyebrow}>{current.card.courseTitle} · {current.card.weekTitle}</Text>
            <Text style={styles.subject}>{current.card.front}</Text>
            {revealed && <>
              <View style={styles.divider} />
              <Text style={styles.answer}>{current.card.back}</Text>
              {current.card.sourceQuote ? <Text style={styles.quote}>“{current.card.sourceQuote}”</Text> : null}
              {current.card.slideId ? <Pressable accessibilityRole="button" hitSlop={8} style={styles.sourceLink} onPress={() => void openSource(current.card)}>
                <Text style={styles.sourceText}>{t('Xem slide nguồn')}</Text>
              </Pressable> : null}
            </>}
          </ScrollView>
        ) : revealed ? (
          <Image source={{ uri: current.photo.uri }} style={styles.image} resizeMode="contain" />
        ) : (
          <View style={styles.prompt}>
            <Text style={styles.subject}>{current.photo.subjectName}</Text>
            <Text style={styles.description}>{current.photo.note || t("Hãy nhớ lại nội dung trong ảnh.")}</Text>
          </View>
        )}
      </View>

      {!revealed && practice ? (
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canReveal }}
            style={[styles.revealButton, !canReveal && styles.disabled]}
            disabled={!canReveal}
            onPress={() => setRevealed(true)}
          >
            <Text style={styles.revealText}>{!canReveal ? t("Dành 3 giây để nhớ lại…") : t("Lật thẻ")}</Text>
          </Pressable>
        </View>
      ) : revealed && practice ? (
        <View style={styles.controls}>
          <Pressable accessibilityRole="button" disabled={busy} style={[styles.revealButton, busy && styles.disabled]} onPress={() => answer('remembered')}>
            <Text style={styles.revealText}>{t("Tiếp")}</Text>
          </Pressable>
          {current.kind === 'card' ? <Pressable accessibilityRole="button" disabled={startingTutor} style={[styles.relearnButton, startingTutor && styles.disabled]} onPress={() => void relearn(current.card)}>
            <Text style={styles.relearnText}>{t("Học lại với gia sư")}</Text>
          </Pressable> : null}
        </View>
      ) : !revealed ? (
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
            <Text style={styles.revealText}>{!canReveal ? t("Dành 3 giây để nhớ lại…") : current.kind === 'card' ? t("Lật thẻ") : t("Lật ảnh")}</Text>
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
      <SlideViewer slide={viewing} onClose={() => setViewing(null)} />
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
  prompt: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28 },
  eyebrow: { color: colors.muted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  divider: { alignSelf: 'stretch', height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  answer: { color: colors.text, fontSize: 18, lineHeight: 26, textAlign: 'center' },
  quote: { color: colors.muted, fontStyle: 'italic', lineHeight: 20, textAlign: 'center' },
  sourceLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  sourceText: { color: colors.primary, fontWeight: '700' },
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
  relearnButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.primary },
  relearnText: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  fill: { flex: 1, backgroundColor: colors.background },
  filters: { gap: 6, paddingTop: 8, paddingHorizontal: 16 },
  chipRow: { gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '700' },
  chipTextSelected: { color: colors.onPrimary, fontWeight: '800' },
  examLine: { color: colors.muted, fontWeight: '700' },
  continueButton: { alignSelf: 'stretch', marginTop: 8, paddingHorizontal: 24 },
  disabled: { opacity: 0.45 },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ratingPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  ratingText: { color: colors.text, fontWeight: '700' },
  ratingTextPrimary: { color: colors.onPrimary },
  doneIcon: { color: colors.primary, fontSize: 52, fontWeight: '800' }
});
