import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { getCourse, setCourseOrganization, setCourseSharing, type CourseDetail, type CourseMode } from '@/api/courses';
import { deleteDeck, getDeck, listDecks, retryDeck, updateDeckKind, type DeckSummary } from '@/api/decks';
import { getJob } from '@/api/jobs';
import { getSlideImageUrl, listSlides, type SlideSummary } from '@/api/slides';
import { generateSlideCards } from '@/api/cards';
import { Button } from '@/components/ui';
import { slidesOfDeck } from '@/domain/deck-slides';
import { DataState } from '@/components/DataState';
import { SlideViewer, type SlideView } from '@/components/SlideViewer';
import { cacheCourseDetail, getCachedCourse, upsertCourseCache, listCachedDecks, replaceDeckCache } from '@/db/course.repository';
import { chooseWeekId } from '@/features/course-selection';
import { CourseRoadmaps } from '@/features/tutor/CourseRoadmaps';
import { TutorEntry } from '@/features/tutor/TutorEntry';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { listLocalCaptures, processCaptureQueue, type LocalCapture } from '@/queue/capture-queue';
import { DECK_MIME_TYPES, discardDeckUpload, enqueueDeckUpload, listDeckUploadJobs, processDeckUploadQueue, retryDeckUpload, type DeckUploadJob } from '@/queue/deck-upload-queue';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const POLL_DELAY_MS = 2500;

export default function CourseDetailScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ courseId: string }>();
  const courseId = Array.isArray(params.courseId) ? params.courseId[0] : params.courseId;
  const generation = useRef(0);
  const requestedWeekId = useRef<string | null>(null);
  const [course, setCourse] = useState<CourseDetail>();
  const [weekId, setWeekId] = useState<string | null>(null);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [jobs, setJobs] = useState<DeckUploadJob[]>([]);
  const [captures, setCaptures] = useState<LocalCapture[]>([]);
  const router = useRouter();
  const [slides, setSlides] = useState<Record<string, SlideSummary[]>>({});
  const [viewing, setViewing] = useState<SlideView | null>(null);
  const [viewingSlide, setViewingSlide] = useState<SlideSummary | null>(null);
  const [generating, setGenerating] = useState(false);

  async function draftFromSlide(slide: SlideSummary): Promise<void> {
    setGenerating(true);
    try {
      await generateSlideCards(slide.id);
      setViewing(null);
      Alert.alert(t('Đang tạo thẻ nháp'), t('AI đang tạo thẻ từ slide {n}. Duyệt chúng trong tab Thẻ ôn.', { n: slide.index }));
    } catch (cause) {
      Alert.alert(t('Không tạo được thẻ'), messageOf(cause));
    } finally {
      setGenerating(false);
    }
  }

  async function openSlide(slide: SlideSummary): Promise<void> {
    const caption = `${slide.deckFileName} · ${t('Slide {n}', { n: slide.index })}`;
    // The thumbnail is already on screen; fall back to it when the full image cannot be fetched.
    const uri = await getSlideImageUrl(slide.id).then(({ url }) => url, () => slide.thumbnailUrl);
    setViewingSlide(slide);
    setViewing({ uri, caption });
  }
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryingDeckId, setRetryingDeckId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  /** `withDecks` is false for TUTOR_FREE and PHOTO_NOTES courses, which never have decks. */
  const refreshDecks = useCallback(async (targetWeekId: string, allowCache = true, withDecks = true) => {
    if (!courseId) return;
    const [cachedDecks, nextJobs, nextCaptures] = await Promise.all([
      allowCache ? listCachedDecks(courseId, targetWeekId).catch(() => []) : Promise.resolve([]),
      listDeckUploadJobs(courseId, targetWeekId).catch(() => []),
      listLocalCaptures(courseId, targetWeekId).catch(() => [])
    ]);
    if (allowCache && cachedDecks.length) setDecks(cachedDecks);
    setJobs(nextJobs);
    setCaptures(nextCaptures);
    if (!withDecks) return;
    const remote = await listDecks(targetWeekId);
    await replaceDeckCache(courseId, targetWeekId, remote);
    setDecks(remote);
  }, [courseId]);

  const load = useCallback(async (asRefresh = false) => {
    if (!courseId) return;
    const current = ++generation.current;
    asRefresh ? setRefreshing(true) : setLoading(true);
    setError(false);
    const cached = await getCachedCourse(courseId).catch(() => null);
    if (current === generation.current && cached) setCourse(cached);
    try {
      const remote = await getCourse(courseId);
      await cacheCourseDetail(remote);
      if (current !== generation.current) return;
      setCourse(remote);
      const selected = chooseWeekId(remote.weeks, requestedWeekId.current);
      setWeekId(selected);
      if (selected) await refreshDecks(selected, true, remote.mode === 'FULL');
    } catch {
      if (current === generation.current && !cached) setError(true);
      const selected = cached ? chooseWeekId(cached.weeks, requestedWeekId.current) : null;
      if (current === generation.current) setWeekId(selected);
      if (selected) await refreshDecks(selected, true, cached?.mode === 'FULL').catch(() => undefined);
    } finally {
      if (current === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, [courseId, refreshDecks]);

  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  // Coming back from "Quản lý chương" picks up renamed, added or reordered chapters.
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    if (focused.current) void load(true);
    focused.current = true;
  }, [load]));

  const mode = course?.mode;
  useEffect(() => {
    // A TUTOR_FREE course has neither decks nor captures to sync.
    if (!weekId || !mode || mode === 'TUTOR_FREE') return;
    const timer = setInterval(() => {
      void Promise.all([processDeckUploadQueue(), processCaptureQueue()]).then(() => refreshDecks(weekId, false, mode === 'FULL')).catch(() => undefined);
    }, POLL_DELAY_MS);
    return () => clearInterval(timer);
  }, [refreshDecks, weekId, mode]);

  useEffect(() => {
    const pending = decks.filter((deck) => deck.status === 'PROCESSING' || deck.status === 'UPLOADED');
    if (!pending.length) return;
    const timer = setInterval(() => {
      void Promise.all(pending.map(async (deck) => {
        const job = deck.jobId ? await getJob(deck.jobId).catch(() => null) : null;
        const latest = await getDeck(deck.id).catch(() => null);
        if (latest) setDecks((current) => current.map((item) => item.id === latest.id ? latest : item));
        if (job?.status === 'SUCCEEDED') {
          const deckSlides = slidesOfDeck(await listSlides(weekId as string).catch(() => []), deck.id);
          setSlides((current) => ({ ...current, [deck.id]: deckSlides }));
        }
      }));
    }, POLL_DELAY_MS);
    return () => clearInterval(timer);
  }, [decks]);

  async function selectWeek(nextWeekId: string): Promise<void> {
    requestedWeekId.current = nextWeekId;
    setWeekId(nextWeekId);
    setDecks([]);
    setCaptures([]);
    setSlides({});
    try { await refreshDecks(nextWeekId); }
    catch (cause) { Alert.alert(t('Không tải được tài liệu'), messageOf(cause)); }
  }

  async function toggleSharing(value: boolean): Promise<void> {
    if (!courseId) return;
    setSharing(true);
    try {
      const updated = await setCourseSharing(courseId, value);
      await upsertCourseCache(updated).catch(() => undefined);
      setCourse((current) => current ? { ...current, sharedWithServer: updated.sharedWithServer } : current);
    } catch (cause) {
      Alert.alert(t('Không đổi được chia sẻ'), messageOf(cause));
    } finally {
      setSharing(false);
    }
  }

  function confirmChapters(): void {
    if (!courseId) return;
    Alert.alert(t('Sắp xếp theo bài/chương?'), t('Các tuần hiện có thành chương, giữ nguyên tên và tài liệu. Sau đó bạn tự thêm, đổi tên và sắp xếp chương.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Chuyển'), onPress: () => void setCourseOrganization(courseId, 'CHAPTER')
        .then(async (updated) => { await cacheCourseDetail(updated).catch(() => undefined); setCourse(updated); })
        .catch((cause) => Alert.alert(t('Chưa chuyển được'), messageOf(cause))) }
    ]);
  }

  async function pickFile(): Promise<void> {
    if (!courseId || !weekId) return;
    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [...DECK_MIME_TYPES],
        copyToCacheDirectory: true,
        multiple: false
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      const mimeType = asset.mimeType ?? mimeTypeFromName(asset.name);
      await enqueueDeckUpload({
        courseId,
        weekId,
        title: stripExtension(asset.name),
        uri: asset.uri,
        filename: asset.name,
        mimeType,
        fileSize: asset.size
      });
      await processDeckUploadQueue();
      await refreshDecks(weekId, false);
    } catch (cause) {
      Alert.alert(t('Không thêm được tài liệu'), messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleDeckKind(deck: DeckSummary): Promise<void> {
    try {
      const latest = await updateDeckKind(deck.id, deck.kind === 'EXERCISE' ? 'LECTURE' : 'EXERCISE');
      setDecks((current) => current.map((item) => item.id === latest.id ? latest : item));
    } catch (cause) {
      Alert.alert(t('Không đổi được loại tài liệu'), messageOf(cause));
    }
  }

  function confirmDeleteDeck(deck: DeckSummary): void {
    Alert.alert(t('Xoá tài liệu "{a}"?', { a: deck.fileName }), t('Slide của tài liệu sẽ bị xoá; ảnh chụp đã gắn vào các slide này quay về chưa gắn slide, thẻ ôn vẫn giữ.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Xoá'), style: 'destructive', onPress: () => void (async () => {
        try {
          await deleteDeck(deck.id);
          setDecks((current) => current.filter((item) => item.id !== deck.id));
          if (weekId) await refreshDecks(weekId, false);
        } catch (cause) {
          Alert.alert(t('Chưa xoá được'), messageOf(cause));
        }
      })() }
    ]);
  }

  function confirmDiscardUpload(job: DeckUploadJob): void {
    Alert.alert(t('Bỏ tệp "{a}"?', { a: job.title }), t('Tệp chưa lên server; bỏ thì xoá khỏi hàng đợi trên máy.'), [
      { text: t('Hủy'), style: 'cancel' },
      { text: t('Bỏ'), style: 'destructive', onPress: () => void discardDeckUpload(job.id).then(() => { if (weekId) return refreshDecks(weekId, false); }) }
    ]);
  }

  async function retryFailedDeck(deck: DeckSummary): Promise<void> {
    setRetryingDeckId(deck.id);
    try {
      // The returned deck is UPLOADED, so the status poll above picks it up.
      const latest = await retryDeck(deck.id);
      setDecks((current) => current.map((item) => item.id === latest.id ? latest : item));
    } catch (cause) {
      Alert.alert(t('Không xử lý lại được tài liệu'), messageOf(cause));
    } finally {
      setRetryingDeckId(null);
    }
  }

  async function loadDeckSlides(deck: DeckSummary): Promise<void> {
    try {
      const nextSlides = slidesOfDeck(await listSlides(weekId as string), deck.id);
      setSlides((current) => ({ ...current, [deck.id]: nextSlides }));
    } catch (cause) {
      Alert.alert(t('Không tải được slide'), messageOf(cause));
    }
  }

  if (loading && !course) return <DataState loading message="" onRetry={() => void load()} />;
  if (error || !course) return <DataState loading={false} message={t('Không tải được chi tiết môn học.')} onRetry={() => void load()} />;
  const selectedWeek = course.weeks.find((week) => week.id === weekId);
  const chapters = course.organization === 'CHAPTER';

  return <>
    <Stack.Screen options={{ headerShown: true, title: course.title }} />
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.hero}>
        <Text style={styles.title}>{course.title}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/courses/edit/[courseId]', params: { courseId } })}>
          <Text style={styles.link}>{t('Sửa hoặc xoá môn học')}</Text>
        </Pressable>
        {course.code ? <Text style={styles.code}>{course.code}</Text> : null}
      </View>
      <Button label={t('Hiệu suất môn này')} icon="chart.bar" variant="outline" onPress={() => router.push(('/performance?courseId=' + course.id) as never)} />
      {course.mode !== 'TUTOR_FREE' ? <View style={styles.shareRow}>
        <View style={styles.flex}>
          <Text style={styles.deckTitle}>{t('Chia sẻ với thành viên trong server')}</Text>
          <Text style={styles.caption}>{t('Người khác xem được tài liệu và thẻ đã duyệt, không gồm ảnh chụp và buổi gia sư.')}</Text>
        </View>
        <Switch
          accessibilityLabel={t('Chia sẻ với thành viên trong server')}
          value={course.sharedWithServer}
          disabled={sharing}
          onValueChange={(value) => void toggleSharing(value)}
          trackColor={{ true: colors.primary }}
        />
      </View> : null}
      {course.mode === 'FULL' ? <>
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>{chapters ? t('Chọn chương') : t('Chọn tuần')}</Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => chapters
            ? router.push({ pathname: '/courses/chapters/[courseId]', params: { courseId } })
            : confirmChapters()}>
            <Text style={styles.link}>{chapters ? t('Quản lý chương') : t('Sắp xếp theo bài/chương')}</Text>
          </Pressable>
        </View>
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
        {selectedWeek ? <>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void pickFile()} style={[styles.primaryButton, busy && styles.disabled]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('Thêm PDF hoặc PowerPoint')}</Text>}
          </Pressable>
          <Text style={styles.hint}>{t('Tệp được lưu trong hàng đợi trên máy và tự gửi lại khi kết nối khả dụng.')}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/captures/new', params: { courseId, weekId: selectedWeek.id } })} style={styles.retryButton}>
            <Text style={styles.retryText}>{chapters ? t('Chụp slide hoặc bảng của chương') : t('Chụp slide hoặc bảng trong tuần')}</Text>
          </Pressable>
          <TutorEntry weekId={selectedWeek.id} courseTitle={course.title} chapters={chapters} />
        </> : null}
      </> : null}
      {/* TUTOR_FREE and PHOTO_NOTES live in their single hidden week, which is never shown. */}
      {course.mode === 'PHOTO_NOTES' && selectedWeek ? <>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/captures/new', params: { courseId, weekId: selectedWeek.id } })} style={styles.primaryButton}>
          <Text style={styles.primaryText}>{t('Chụp vở hoặc bảng')}</Text>
        </Pressable>
        <Text style={styles.hint}>{t('Ảnh chỉ lưu trên máy; chữ nhận dạng được dùng để tạo thẻ và cho gia sư.')}</Text>
        <TutorEntry weekId={selectedWeek.id} mode="PHOTO_NOTES" courseTitle={course.title} />
      </> : null}
      {course.mode === 'TUTOR_FREE' && selectedWeek ? <TutorEntry weekId={selectedWeek.id} mode="TUTOR_FREE" courseTitle={course.title} /> : null}
      {selectedWeek ? <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/cards/new', params: { weekId: selectedWeek.id, context: `${course.title} · ${selectedWeek.title}` } })}
        style={styles.retryButton}
      >
        <Text style={styles.retryText}>{t('Tự viết thẻ')}</Text>
      </Pressable> : null}
      <CourseRoadmaps courseId={courseId} />
      {captures.length ? <Text style={styles.sectionTitle}>{course.mode === 'FULL' ? chapters ? t('Ảnh chụp trong chương') : t('Ảnh chụp trong tuần') : t('Ảnh chụp')}</Text> : null}
      {course.mode === 'PHOTO_NOTES' && selectedWeek && captures.length === 0 ? <Text style={styles.empty}>{t('Chưa có ảnh chụp nào trong môn này.')}</Text> : null}
      {captures.map((capture) => <Pressable
        key={capture.id}
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/captures/[captureId]', params: { captureId: capture.id } })}
        style={styles.jobCard}
      >
        <Image source={{ uri: capture.uri }} style={styles.captureThumb} resizeMode="cover" />
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.deckTitle}>{capture.ocrText.split('\n')[0] || t('Ảnh chưa có chữ')}</Text>
          <Text style={styles.caption}>{captureStatusLabel(capture, course.mode)}</Text>
        </View>
      </Pressable>)}
      {jobs.map((job) => <View key={job.id} style={styles.jobCard}>
        <View style={styles.flex}>
          <Text style={styles.deckTitle}>{job.title}</Text>
          <Text style={styles.caption}>{uploadStatusLabel(job)}{job.lastError ? ` · ${job.lastError}` : ''}</Text>
        </View>
        {(job.status === 'failed' || job.status === 'blocked') ? <Pressable onPress={() => void retryDeckUpload(job.id).then(() => { if (weekId) return refreshDecks(weekId, false); })} style={styles.retryButton}>
          <Text style={styles.retryText}>{t('Thử lại')}</Text>
        </Pressable> : null}
        {(job.status === 'failed' || job.status === 'blocked') ? <Pressable accessibilityRole="button" onPress={() => confirmDiscardUpload(job)} style={styles.retryButton}>
          <Text style={styles.dangerText}>{t('Bỏ')}</Text>
        </Pressable> : null}
      </View>)}
      {course.mode === 'FULL' && selectedWeek ? <Text style={styles.sectionTitle}>{chapters ? t('Tài liệu trong chương') : t('Tài liệu trong tuần')}</Text> : null}
      {course.mode === 'FULL' && selectedWeek && decks.length === 0 && jobs.length === 0 ? <Text style={styles.empty}>{chapters ? t('Chưa có tài liệu trong chương này.') : t('Chưa có tài liệu trong tuần này.')}</Text> : null}
      {decks.map((deck) => <View key={deck.id} style={styles.deckCard}>
        <View style={styles.deckHeader}>
          <View style={styles.flex}>
            <Text style={styles.deckTitle}>{deck.fileName}</Text>
            <Text style={styles.caption}>{deckStatusLabel(deck)} · {deck.slideCount ?? deck.pageCount ?? 0} {t('slide')}</Text>
            {deck.status === 'FAILED' && deck.error?.message ? <Text style={styles.caption}>{deck.error.message}</Text> : null}
            {deck.kind ? <Pressable
              accessibilityRole="button"
              accessibilityHint={t('Chạm để đổi giữa slide giảng và bài tập')}
              onPress={() => void toggleDeckKind(deck)}
            >
              <Text style={styles.retryText}>{deck.kind === 'EXERCISE' ? t('Bài tập') : t('Slide giảng')} · {t('Đổi loại')}</Text>
            </Pressable> : null}
            {deck.status === 'READY' || deck.status === 'FAILED' ? <Pressable accessibilityRole="button" onPress={() => confirmDeleteDeck(deck)}>
              <Text style={styles.dangerText}>{t('Xoá tài liệu')}</Text>
            </Pressable> : null}
          </View>
          {deck.status === 'READY' ? <Pressable onPress={() => void loadDeckSlides(deck)} style={styles.retryButton}>
            <Text style={styles.retryText}>{slides[deck.id] ? t('Làm mới') : t('Xem slide')}</Text>
          </Pressable> : deck.status === 'FAILED' ? <Pressable
            accessibilityRole="button"
            disabled={retryingDeckId === deck.id}
            onPress={() => void retryFailedDeck(deck)}
            style={[styles.retryButton, retryingDeckId === deck.id && styles.disabled]}
          >
            <Text style={styles.retryText}>{t('Thử lại')}</Text>
          </Pressable> : <ActivityIndicator />}
        </View>
        {slides[deck.id] ? <View style={styles.slideGrid}>{slides[deck.id]!.map((slide) => <Pressable
          key={slide.id}
          accessibilityRole="button"
          accessibilityLabel={t('Mở slide {n}', { n: slide.index })}
          onPress={() => void openSlide(slide)}
          style={styles.slideCell}
        >
          <Image source={{ uri: slide.thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
          <Text style={styles.slideNumber}>{slide.index}</Text>
        </Pressable>)}</View> : null}
      </View>)}
    </ScrollView>
    <SlideViewer slide={viewing} onClose={() => setViewing(null)}>
      {viewingSlide ? <View style={styles.viewerActions}>
        <Button label={t('Tạo thẻ nháp bằng AI')} icon="sparkles" loading={generating} disabled={generating} onPress={() => void draftFromSlide(viewingSlide)} />
        <Button label={t('Tự viết thẻ cho slide này')} icon="pencil" variant="outline" disabled={generating} onPress={() => {
          setViewing(null);
          router.push({ pathname: '/cards/new', params: { weekId: selectedWeek?.id ?? '', slideId: viewingSlide.id, context: viewing?.caption ?? '' } });
        }} />
      </View> : null}
    </SlideViewer>
  </>;
}

function stripExtension(filename: string): string { return filename.replace(/\.(pdf|pptx)$/i, ''); }
function mimeTypeFromName(filename: string): string {
  if (/\.pdf$/i.test(filename)) return 'application/pdf';
  return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
}
function messageOf(cause: unknown): string { return cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'); }
function uploadStatusLabel(job: DeckUploadJob): string {
  if (job.status === 'uploading') return t('Đang tải lên…');
  if (job.status === 'failed') return t('Chờ thử lại');
  if (job.status === 'blocked') return t('Cần xử lý thủ công');
  return t('Đang chờ tải lên');
}
function captureStatusLabel(capture: LocalCapture, mode: CourseMode): string {
  if (capture.syncStatus !== 'synced') return capture.syncStatus === 'blocked' ? t('Cần xử lý thủ công') : t('Đang chờ đồng bộ');
  if (mode === 'PHOTO_NOTES') return t('Đã đồng bộ');
  if (capture.confirmPending) return t('Lựa chọn đang chờ đồng bộ lên máy chủ.');
  if (capture.matchStatus === 'CONFIRMED') return t('Đã gắn slide');
  if (capture.matchStatus === 'NONE') return t('Không thuộc slide');
  if (capture.matchStatus === 'SUGGESTED') return t('Có gợi ý — cần xác nhận');
  return t('Chờ tài liệu để gợi ý slide');
}
function deckStatusLabel(deck: DeckSummary): string {
  if (deck.status === 'READY') return t('Sẵn sàng');
  if (deck.status === 'FAILED') return t('Xử lý thất bại');
  if (deck.status === 'PROCESSING') return t('Đang tạo slide…');
  return t('Đang tải lên…');
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 48, gap: 14, backgroundColor: colors.background },
  hero: { gap: 4 },
  title: { color: colors.text, fontSize: 27, fontWeight: '900' },
  code: { color: colors.muted, fontWeight: '700' },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  link: { color: colors.primary, fontWeight: '700' },
  weekRow: { gap: 8, paddingRight: 16 },
  weekChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  weekChipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  weekText: { color: colors.text, fontWeight: '700' },
  weekTextSelected: { color: colors.onPrimary },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  hint: { color: colors.muted, lineHeight: 19 },
  viewerActions: { gap: 8 },
  empty: { padding: 20, color: colors.muted, textAlign: 'center' },
  jobCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface },
  deckCard: { padding: 14, gap: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  deckHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  deckTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  caption: { color: colors.muted, fontSize: 13, marginTop: 3 },
  retryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.primary },
  retryText: { color: colors.primary, fontWeight: '800' },
  dangerText: { color: colors.danger, fontWeight: '800' },
  slideGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slideCell: { width: '48%', aspectRatio: 16 / 10, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.background },
  thumbnail: { width: '100%', height: '100%' },
  captureThumb: { width: 64, height: 48, borderRadius: 8, backgroundColor: colors.background },
  slideNumber: { position: 'absolute', bottom: 5, right: 6, color: '#fff', fontWeight: '900', backgroundColor: colors.overlay, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }
});
