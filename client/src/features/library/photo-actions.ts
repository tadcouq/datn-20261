import { removeCapture } from '../../platform/capture-storage';
import { deletePhotoRecord, type PhotoRecord } from '../../db/photo.repository';
import { refreshReviewReminder } from '../../reminders/review-reminder';
import { enqueueRemoteDeletesForPhoto, processRemoteDeleteQueue } from '../../queue/delete-queue';

export async function deleteLocalPhoto(photo: PhotoRecord): Promise<void> {
  await enqueueRemoteDeletesForPhoto(photo.id);
  await deletePhotoRecord(photo.id);
  await removeCapture(photo.uri);
  void refreshReviewReminder().catch(() => undefined);
  void processRemoteDeleteQueue().catch(() => undefined);
}
