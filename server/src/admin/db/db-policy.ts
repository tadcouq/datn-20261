/** Hand-written: models absent here are read-only and not deletable. Bytes columns are always masked (see db-catalog). */
export interface DbRule { editable: string[]; deletable: boolean; masked: string[] }

export const DB_POLICY: Record<string, DbRule> = {
  User: { editable: ['displayName', 'tutorOptIn', 'deletedAt'], deletable: false, masked: ['passwordHash'] },
  ServerSetting: { editable: ['tutorForMembers', 'courseSharing'], deletable: false, masked: [] },
  // Text, flags, enums and archive dates only: never keys, file paths/keys, hashes, counters or Prisma-managed timestamps.
  Course: { editable: ['title', 'code', 'sharedWithServer', 'archivedAt'], deletable: true, masked: [] },
  Week: { editable: ['title'], deletable: true, masked: [] },
  Deck: { editable: ['fileName', 'status', 'errorCode', 'errorMessage'], deletable: true, masked: [] },
  Slide: { editable: ['text'], deletable: true, masked: [] },
  Capture: { editable: ['ocrText', 'ocrSource', 'matchStatus', 'note'], deletable: true, masked: [] },
  Card: { editable: ['front', 'back', 'sourceQuote', 'state', 'flag', 'promptVersion', 'generator'], deletable: true, masked: [] },
  CardReview: { editable: [], deletable: true, masked: [] },
  ProcessingJob: { editable: [], deletable: true, masked: [] },
  TutorSession: { editable: [], deletable: true, masked: [] },
  TutorPlanNode: { editable: [], deletable: false, masked: [] },
  TutorEvent: { editable: [], deletable: false, masked: [] },
  Session: { editable: [], deletable: true, masked: ['tokenHash'] },
  UserAiProvider: { editable: [], deletable: true, masked: ['keyCiphertext', 'keyIv', 'keyTag'] },
  IdempotencyRecord: { editable: [], deletable: true, masked: ['fingerprint', 'response'] },
  AuditLog: { editable: [], deletable: false, masked: [] }
};
