import type { TutorAssessment, TutorEvent, TutorNodeStatus, TutorPhase, TutorStatus } from '../domain/tutor';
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
  /** Null until the tutor rates the session; older servers do not send it. */
  assessment?: TutorAssessment | null;
  createdAt: string;
  endedAt: string | null;
}

export interface TutorSessionListItem extends TutorSessionView {
  runtime: string;
  weekTitle: string;
  plan: { total: number; known: number; checked: number };
}

export interface TutorSessionDetail {
  session: TutorSessionView;
  nodes: { key: string; title: string; dependsOn: string[]; status: TutorNodeStatus; note: string | null; summary: string | null; quizTarget: number; quizAsked: number }[];
  events: TutorEvent[];
}

export type ClaudeAgentStatus = 'disabled' | 'not-installed' | 'update-required' | 'not-authenticated' | 'error' | 'ready';

/** Server-run AI runtimes; Claude Agent is present for the admin, or for members once the host opens it. */
export interface AiRuntimes {
  /** Newer servers describe the tutor's runtime here; older ones only send `claudeAgent`. */
  tutor?: { runtime: string; label: string; status: ClaudeAgentStatus; optedIn: boolean; version?: string | null; message?: string | null };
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

export function listTutorSessions(scope: { weekId: string } | { courseId: string }): Promise<TutorSessionListItem[]> {
  const query = 'weekId' in scope ? `weekId=${encodeURIComponent(scope.weekId)}` : `courseId=${encodeURIComponent(scope.courseId)}`;
  return apiRequest(`/tutor/sessions?${query}`);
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
