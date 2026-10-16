import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { createPhoto } from '../../db/photo.repository';
import { setSetting } from '../../db/settings.repository';

const CAPTURE_DIRECTORY = `${FileSystem.documentDirectory}captures/`;

function localDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export async function saveCapture(input: {
  temporaryUri: string;
  width: number;
  height: number;
  subjectName: string;
  note?: string;
}): Promise<string> {
  if (!FileSystem.documentDirectory) throw new Error('App storage is unavailable');
  const id = Crypto.randomUUID();
  const destination = `${CAPTURE_DIRECTORY}${id}.jpg`;
  const capturedAt = new Date();
  const firstReview = new Date(capturedAt);
  firstReview.setDate(firstReview.getDate() + 1);

  await FileSystem.makeDirectoryAsync(CAPTURE_DIRECTORY, { intermediates: true });
  await FileSystem.moveAsync({ from: input.temporaryUri, to: destination });

  try {
    await createPhoto({
      id,
      uri: destination,
      width: input.width,
      height: input.height,
      subjectName: input.subjectName,
      note: input.note,
      capturedAt: capturedAt.toISOString(),
      capturedLocalDate: localDate(capturedAt),
      deviceTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      nextReviewAt: firstReview.toISOString()
    });
    if (input.subjectName.trim()) await setSetting('lastSubjectName', input.subjectName.trim());
    return id;
  } catch (error) {
    await FileSystem.deleteAsync(destination, { idempotent: true });
    throw error;
  }
}
