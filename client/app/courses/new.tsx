import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { createCourse, type CourseMode, type CourseOrganization } from '@/api/courses';
import { upsertCourseCache } from '@/db/course.repository';
import { MODES } from '@/domain/course-mode';
import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Alert } from '@/platform/alert';
import { markOnboardingDone } from '@/settings/onboarding';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

const ORGANIZATIONS: readonly { organization: CourseOrganization; label: string; description: string }[] = [
  { organization: 'CHAPTER', label: 'Theo bài/chương', description: 'Bạn tự thêm, đặt tên và sắp xếp các chương; không cần lịch học.' },
  { organization: 'WEEK', label: 'Theo tuần', description: 'Tạo sẵn các tuần theo ngày bắt đầu và số tuần của học kỳ.' }
];

export default function NewCourseScreen() {
  useLanguage();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const onboarding = useLocalSearchParams<{ onboarding?: string }>().onboarding === '1';
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<CourseMode>('FULL');
  const [organization, setOrganization] = useState<CourseOrganization>('CHAPTER');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [totalWeeks, setTotalWeeks] = useState('12');
  const [busy, setBusy] = useState(false);

  async function finishOnboarding(): Promise<void> {
    await markOnboardingDone();
    router.replace('/(tabs)/today');
  }

  async function submit(): Promise<void> {
    setBusy(true);
    try {
      const course = await createCourse({ title: name, code, mode, organization, startDate, totalWeeks: Number(totalWeeks) });
      await upsertCourseCache(course);
      if (onboarding) await finishOnboarding();
      else router.replace(('/courses/' + course.id) as never);
    } catch (cause) {
      Alert.alert(t('Không tạo được môn học'), cause instanceof Error ? t(cause.message) : t('Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Stack.Screen options={{
      headerShown: true,
      title: t('Tạo môn học'),
      headerRight: onboarding ? () => <Pressable accessibilityRole="button" onPress={() => void finishOnboarding()} style={styles.skip}><Text style={styles.skipText}>{t('Bỏ qua')}</Text></Pressable> : undefined
    }} />
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {onboarding ? <StepHeader step={5} title={t('Môn học đầu tiên')} body={t('Tài liệu, ảnh chụp và thẻ ôn đều nằm trong một môn. Chọn loại môn bên dưới; đổi tên hay sắp xếp lại được về sau.')} /> : null}
      <TextInput accessibilityLabel={t('Tên môn học')} value={name} onChangeText={setName} placeholder={t('Tên môn học')} style={styles.input} />
      <Text style={styles.label}>{t('Loại môn học')}</Text>
      <View accessibilityRole="radiogroup" style={styles.modes}>
        {MODES.map((item) => <Pressable
          key={item.mode}
          accessibilityRole="radio"
          accessibilityState={{ checked: mode === item.mode }}
          onPress={() => setMode(item.mode)}
          style={[styles.modeOption, mode === item.mode && styles.modeSelected]}
        >
          <Text style={styles.modeLabel}>{t(item.label)}</Text>
          <Text style={styles.caption}>{t(item.description)}</Text>
        </Pressable>)}
      </View>
      <Text style={styles.caption}>{t('Không đổi được loại sau khi tạo.')}</Text>
      {mode === 'FULL' ? <>
        <Text style={styles.label}>{t('Sắp xếp tài liệu')}</Text>
        <View accessibilityRole="radiogroup" style={styles.modes}>
          {ORGANIZATIONS.map((item) => <Pressable
            key={item.organization}
            accessibilityRole="radio"
            accessibilityState={{ checked: organization === item.organization }}
            onPress={() => setOrganization(item.organization)}
            style={[styles.modeOption, organization === item.organization && styles.modeSelected]}
          >
            <Text style={styles.modeLabel}>{t(item.label)}</Text>
            <Text style={styles.caption}>{t(item.description)}</Text>
          </Pressable>)}
        </View>
        {organization === 'WEEK' ? <>
          <TextInput accessibilityLabel={t('Ngày bắt đầu')} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" style={styles.input} />
          <TextInput accessibilityLabel={t('Số tuần')} value={totalWeeks} onChangeText={setTotalWeeks} keyboardType="number-pad" style={styles.input} />
        </> : null}
      </> : null}
      <TextInput accessibilityLabel={t('Mã môn (không bắt buộc)')} value={code} onChangeText={setCode} placeholder={t('Mã môn (không bắt buộc)')} style={styles.input} autoCapitalize="characters" />
      <Pressable accessibilityRole="button" disabled={!name.trim() || busy} onPress={() => void submit()} style={[styles.primaryButton, (!name.trim() || busy) && styles.disabled]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('Tạo')}</Text>}
      </Pressable>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  skipText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  container: { padding: 16, paddingBottom: 40, gap: 10 },
  label: { color: colors.text, fontWeight: '700' },
  modes: { gap: 8 },
  modeOption: { gap: 2, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  modeSelected: { borderWidth: 2, borderColor: colors.primary },
  modeLabel: { color: colors.text, fontWeight: '800' },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  caption: { color: colors.muted }
});
