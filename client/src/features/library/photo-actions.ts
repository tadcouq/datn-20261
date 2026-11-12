import { removeCapture } from '../../platform/capture-storage';
import { deletePhotoRecord, type PhotoRecord } from '../../db/photo.repository';
import { refreshReviewReminder } from '../../reminders/review-reminder';

export async function deleteLocalPhoto(photo: PhotoRecord): Promise<void> {
  await deletePhotoRecord(photo.id);
  await removeCapture(photo.uri);
  void refreshReviewReminder().catch(() => undefined);
}
