import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  getSharedCourse, listSharedCards, listSharedDecks, listSharedSlides,
  type SharedCard, type SharedCourseDetail, type SharedDeck, type SharedSlide
} from '@/api/shared';
import { DataState } from '@/components/DataState';
import { SlideViewer, type SlideView } from '@/components/SlideViewer';
import { Card } from '@/components/ui';
import { slidesOfDeck } from '@/domain/deck-slides';
import { chooseWeekId } from '@/features/course-selection';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

/** Read-only view of a course another member shared: documents, slide thumbnails and accepted cards. Online only. */
export default function SharedCourseScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const generation = useRef(0);
  const [course, setCourse] = useState<SharedCourseDetail>();
  const [weekId, setWeekId] = useState<string | null>(null);
  const [decks, setDecks] = useState<SharedDeck[]>([]);
  const [slides, setSlides] = useState<SharedSlide[]>([]);
  const [viewing, setViewing] = useState<SlideView | null>(null);
  const [cards, setCards] = useState<SharedCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const loadWeek = useCallback(async (course: SharedCourseDetail, targetWeekId: string, current: number) => {
    // PHOTO_NOTES courses have no documents, only the cards of their hidden week.
    const withDecks = course.mode === 'FULL';
    const [nextDecks, nextSlides, nextCards] = await Promise.all([
      withDecks ? listSharedDecks(targetWeekId) : Promise.resolve([]),
      withDecks ? listSharedSlides(targetWeekId) : Promise.resolve([]),
      listSharedCards(targetWeekId)
    ]);
    if (current !== generation.current) return;
    setDecks(nextDecks);
    setSlides(nextSlides);
    setCards(nextCards);
  }, []);

  const load = useCallback(async (asRefresh = false) => {
    if (!courseId) return;
    const current = ++generation.current;
    asRefresh ? setRefreshing(true) : setLoading(true);
    setError(false);
    try {
      const remote = await getSharedCourse(courseId);
      if (current !== generation.current) return;
      setCourse(remote);
      const selected = chooseWeekId(remote.weeks, null);
      setWeekId(selected);
      if (selected) await loadWeek(remote, selected, current);
    } catch {
      if (current === generation.current) setError(true);
    } finally {
      if (current === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [courseId, loadWeek]);

  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);

  async function selectWeek(nextWeekId: string): Promise<void> {
    if (!course) return;
    setWeekId(nextWeekId);
    setDecks([]);
    setSlides([]);
    setCards([]);
    try { await loadWeek(course, nextWeekId, generation.current); }
    catch { setError(true); }
  }

  if (loading && !course) return <DataState loading message="" onRetry={() => void load()} />;
  if (error || !course) return <DataState loading={false} message={t('Không tải được môn học được chia sẻ.')} onRetry={() => void load()} />;
  const chapters = course.organization === 'CHAPTER';

  return <>
    <Stack.Screen options={{ headerShown: true, title: course.title }} />
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.hero}>
        <Text style={styles.title}>{course.title}</Text>
        <Text style={styles.code}>{[course.code, course.ownerName].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.hint}>{t('Chỉ xem. Môn học này do thành viên khác chia sẻ.')}</Text>
      </View>
      {course.mode === 'FULL' ? <>
        <Text style={styles.sectionTitle}>{chapters ? t('Chọn chương') : t('Chọn tuần')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekRow}>
          {course.weeks.map((week) => <Pressable
            key={week.id}
            accessibilityRole="button"
            accessibilityState={{ selected: week.id === weekId }}
            onPress={() => void selectWeek(week.id)}
            style={[styles.weekChip, week.id === weekId && styles.weekChipSelected]}
          >
            <Text style={[styles.weekText, week.id === weekId && styles.weekTextSelected]}>{week.title}</Text>
          </Pressable>)}
        </ScrollView>
        {course.weeks.length === 0 ? <Text style={styles.empty}>{chapters ? t('Môn học chưa có chương nào.') : t('Môn học chưa có tuần nào.')}</Text> : null}
        {weekId ? <Text style={styles.sectionTitle}>{chapters ? t('Tài liệu trong chương') : t('Tài liệu trong tuần')}</Text> : null}
        {weekId && decks.length === 0 ? <Text style={styles.empty}>{chapters ? t('Chưa có tài liệu trong chương này.') : t('Chưa có tài liệu trong tuần này.')}</Text> : null}
        {decks.map((deck) => <Card key={deck.id}>
          <Text style={styles.deckTitle}>{deck.fileName}</Text>
          <Text style={styles.caption}>{deck.slideCount} {t('slide')}</Text>
          <View style={styles.slideGrid}>{slidesOfDeck(slides, deck.id).map((slide) => <Pressable
            key={slide.id}
            accessibilityRole="button"
            accessibilityLabel={t('Mở slide {n}', { n: slide.index })}
            onPress={() => setViewing({ uri: slide.thumbnailUrl, caption: `${deck.fileName} · ${t('Slide {n}', { n: slide.index })}` })}
            style={styles.slideCell}
          >
            <Image source={{ uri: slide.thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
            <Text style={styles.slideNumber}>{slide.index}</Text>
          </Pressable>)}</View>
        </Card>)}
      </> : null}
      {weekId ? <Text style={styles.sectionTitle}>{t('Thẻ đã duyệt')}</Text> : null}
      {weekId && cards.length === 0 ? <Text style={styles.empty}>{chapters ? t('Chưa có thẻ đã duyệt trong chương này.') : t('Chưa có thẻ đã duyệt trong tuần này.')}</Text> : null}
      {cards.map((card) => <Card key={card.id}>
        <Text style={styles.deckTitle}>{card.front}</Text>
        <Text style={styles.cardBack}>{card.back}</Text>
      </Card>)}
    </ScrollView>
    <SlideViewer slide={viewing} onClose={() => setViewing(null)} />
  </>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 48, gap: 14, backgroundColor: colors.background },
  hero: { gap: 4 },
  title: { color: colors.text, fontSize: 27, fontWeight: '900' },
  code: { color: colors.muted, fontWeight: '700' },
  hint: { color: colors.muted, lineHeight: 19 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 },
  weekRow: { gap: 8, paddingRight: 16 },
  weekChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  weekChipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  weekText: { color: colors.text, fontWeight: '700' },
  weekTextSelected: { color: colors.onPrimary },
  empty: { padding: 20, color: colors.muted, textAlign: 'center' },
  deckTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  caption: { color: colors.muted, fontSize: 13 },
  cardBack: { color: colors.text, lineHeight: 21 },
  slideGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slideCell: { width: '48%', aspectRatio: 16 / 10, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.background },
  thumbnail: { width: '100%', height: '100%' },
  slideNumber: { position: 'absolute', bottom: 5, right: 6, color: '#fff', fontWeight: '900', backgroundColor: colors.overlay, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }
});
