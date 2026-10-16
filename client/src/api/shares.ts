import { apiRequest } from './http';

export interface ShareSummary {
  id: string;
  groupId: string;
  ownerId: string;
  clientMediaId: string;
  status: 'ready';
  width: number;
  height: number;
  thumbnailUrl: string;
  createdAt: string;
}

export interface ShareReport {
  id: string;
  status: 'OPEN';
  createdAt: string;
}

export function createShare(input: {
  groupId: string;
  idempotencyKey: string;
  clientMediaId: string;
  capturedAt: string;
  width: number;
  height: number;
  uri: string;
}): Promise<ShareSummary> {
  const body = new FormData();
  body.append('clientMediaId', input.clientMediaId);
  body.append('capturedAt', input.capturedAt);
  body.append('width', String(input.width));
  body.append('height', String(input.height));
  body.append('image', {
    uri: input.uri,
    name: `${input.clientMediaId}.jpg`,
    type: 'image/jpeg'
  } as unknown as Blob);
  return apiRequest(`/groups/${input.groupId}/shares`, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body
  });
}

export function listShares(groupId: string): Promise<ShareSummary[]> {
  return apiRequest(`/groups/${groupId}/shares`);
}

export function getMediaUrl(
  groupId: string,
  shareId: string
): Promise<{ url: string; expiresIn: number }> {
  return apiRequest(`/groups/${groupId}/shares/${shareId}/media`);
}

export function deleteShare(groupId: string, shareId: string): Promise<{ deleted: true }> {
  return apiRequest(`/groups/${groupId}/shares/${shareId}`, { method: 'DELETE' });
}

export function reportShare(groupId: string, shareId: string, reason: string): Promise<ShareReport> {
  return apiRequest(`/groups/${groupId}/shares/${shareId}/reports`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}
