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

/** Server-run AI runtimes; Claude Agent is only present for the server admin. */
export interface AiRuntimes {
  claudeAgent?: { status: ClaudeAgentStatus; version: string | null; message: string | null };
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
