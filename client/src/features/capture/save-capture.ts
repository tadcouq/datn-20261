import { addReviewDays } from '../../domain/time';
import { getReviewIntervals } from '../../settings/review-settings';
import * as Crypto from 'expo-crypto';
import { persistCapture, removeCapture } from '../../platform/capture-storage';
import { createPhoto } from '../../db/photo.repository';
import { setSetting } from '../../db/settings.repository';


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
  const id = Crypto.randomUUID();
  const capturedAt = new Date();
  const firstReview = addReviewDays(capturedAt, (await getReviewIntervals())[0]!);

  const destination = await persistCapture(input.temporaryUri, id);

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
  } catch (error) {
    await removeCapture(destination);
    throw error;
  }
  // A preference failure must not delete an image already committed to SQLite.
  if (input.subjectName.trim()) await setSetting('lastSubjectName', input.subjectName.trim()).catch(() => undefined);
  return id;
}
