import { getDatabase } from '../db/database';
import { deleteSetting, getSetting, setSetting } from '../db/settings.repository';
import { clearUserScopedRows, shouldClearForSessionOwner } from '../db/user-scoped-data';
import { removeAllDeckUploads } from '../platform/deck-upload-storage';
import { removeAllSlideCaptures } from '../platform/slide-capture-storage';
import { waitForCaptureQueueIdle } from '../queue/capture-queue';
import { waitForCardReviewSyncIdle } from '../queue/card-review-sync';
import { waitForDeckUploadQueueIdle } from '../queue/deck-upload-queue';
import { resumeFailedQueueJobs } from '../queue/deck-upload-policy';

const SESSION_OWNER_KEY = 'sessionOwnerUserId';

/** Removes cached server data, pending uploads and slide captures of the account that signed out. */
export async function clearLocalAccountData(): Promise<void> {
  // Never delete files or rows underneath an upload that is still running.
  await Promise.all([waitForDeckUploadQueueIdle(), waitForCaptureQueueIdle(), waitForCardReviewSyncIdle()]);
  await clearUserScopedRows(await getDatabase());
  await removeAllDeckUploads().catch(() => undefined);
  await removeAllSlideCaptures().catch(() => undefined);
  await deleteSetting(SESSION_OWNER_KEY);
}

/** Called after a successful sign-in: data cached for another account is dropped first. */
export async function claimLocalDataFor(userId: string): Promise<void> {
  if (shouldClearForSessionOwner(await getSetting(SESSION_OWNER_KEY), userId)) {
    await clearLocalAccountData();
  }
  await setSetting(SESSION_OWNER_KEY, userId);
  // Same account signing back in: work that hit 401 while signed out runs now.
  await resumeFailedQueueJobs(await getDatabase());
}
