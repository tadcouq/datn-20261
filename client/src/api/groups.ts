import { apiRequest } from './http';

export interface GroupSummary {
  id: string;
  name: string;
  role: 'OWNER' | 'MEMBER';
  memberCount: number;
  createdAt: string;
}

export interface GroupMemberSummary {
  id: string;
  displayName: string | null;
  email: string;
  role: 'OWNER' | 'MEMBER';
  joinedAt: string;
}

export function listGroups(): Promise<GroupSummary[]> {
  return apiRequest('/groups');
}

export function createGroup(name: string): Promise<GroupSummary> {
  return apiRequest('/groups', { method: 'POST', body: JSON.stringify({ name }) });
}

export function joinGroup(code: string): Promise<GroupSummary> {
  return apiRequest('/groups/join', { method: 'POST', body: JSON.stringify({ code }) });
}

export function createInvite(groupId: string): Promise<{ code: string; expiresAt: string }> {
  return apiRequest(`/groups/${groupId}/invites`, { method: 'POST' });
}

export function revokeInvites(groupId: string): Promise<{ revoked: number }> {
  return apiRequest(`/groups/${groupId}/invites`, { method: 'DELETE' });
}

export function listMembers(groupId: string): Promise<GroupMemberSummary[]> {
  return apiRequest(`/groups/${groupId}/members`);
}

export function leaveGroup(groupId: string): Promise<{ left: true }> {
  return apiRequest(`/groups/${groupId}/members/me`, { method: 'DELETE' });
}

export function removeGroupMember(groupId: string, memberId: string): Promise<{ removed: true }> {
  return apiRequest(`/groups/${groupId}/members/${memberId}`, { method: 'DELETE' });
}

export function deleteGroup(groupId: string): Promise<{ deleted: true }> {
  return apiRequest(`/groups/${groupId}`, { method: 'DELETE' });
}
