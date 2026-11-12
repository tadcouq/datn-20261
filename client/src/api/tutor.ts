import type { TutorEvent, TutorNodeStatus, TutorPhase, TutorStatus } from '../domain/tutor';
import { apiRequest } from './http';

export interface TutorSessionView {
  id: string;
  weekId: string;
  goal: string;
  phase: TutorPhase;
  status: TutorStatus;
  model: string;
  cliVersion: string | null;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  lastError: string | null;
  createdAt: string;
  endedAt: string | null;
}

export interface TutorSessionDetail {
  session: TutorSessionView;
  nodes: { key: string; title: string; dependsOn: string[]; status: TutorNodeStatus; note: string | null }[];
  events: TutorEvent[];
}

export type ClaudeAgentStatus = 'disabled' | 'not-installed' | 'update-required' | 'not-authenticated' | 'error' | 'ready';

/** Server-run AI runtimes; Claude Agent is present for the admin, or for members once the host opens it. */
export interface AiRuntimes {
  claudeAgent?: { status: ClaudeAgentStatus; version: string | null; message: string | null; optedIn: boolean };
}

/** `offered`: the host (or admin rights) allows the tutor; `optedIn`: this user switched it on. */
export interface TutorPreference { offered: boolean; optedIn: boolean }

export function getTutorPreference(): Promise<TutorPreference> {
  return apiRequest('/me/tutor');
}

export function setTutorPreference(enabled: boolean): Promise<TutorPreference> {
  return apiRequest('/me/tutor', { method: 'PUT', body: JSON.stringify({ enabled }) });
}

export function getAiRuntimes(): Promise<AiRuntimes> {
  return apiRequest('/ai/runtimes');
}

export function createTutorSession(weekId: string, goal: string): Promise<TutorSessionView> {
  return apiRequest('/tutor/sessions', { method: 'POST', body: JSON.stringify({ weekId, goal }) });
}

export function listTutorSessions(weekId: string): Promise<TutorSessionView[]> {
  return apiRequest(`/tutor/sessions?weekId=${encodeURIComponent(weekId)}`);
}

export function getTutorSession(sessionId: string): Promise<TutorSessionDetail> {
  return apiRequest(`/tutor/sessions/${sessionId}`);
}

export function answerTutor(sessionId: string, answer: { toolCallId: string; answer: string; confidence?: number; thinking?: string }): Promise<{ accepted: true }> {
  return apiRequest(`/tutor/sessions/${sessionId}/answers`, { method: 'POST', body: JSON.stringify(answer) });
}

export function resumeTutor(sessionId: string): Promise<{ accepted: true }> {
  return apiRequest(`/tutor/sessions/${sessionId}/resume`, { method: 'POST' });
}

export function endTutor(sessionId: string): Promise<TutorSessionView> {
  return apiRequest(`/tutor/sessions/${sessionId}/end`, { method: 'POST' });
}
