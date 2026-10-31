import { apiRequest } from './http';

export type ProcessingJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface ProcessingJob {
  id: string;
  refId: string;
  status: ProcessingJobStatus;
  progress: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export function getJob(jobId: string): Promise<ProcessingJob> {
  return apiRequest(`/jobs/${encodeURIComponent(jobId)}`);
}
