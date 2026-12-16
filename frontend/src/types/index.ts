export type Route = 'home' | 'enrollment' | 'system-log' | 'person-details' | 'settings' | 'search';

export type EnrollmentStatus = 'active' | 'pending' | 'rejected';

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  age?: string;
  gender?: string;
  address?: string;
  idNumber?: string;
  statusText?: string;
  otherOne?: string;
  otherTwo?: string;
  imageUrl: string;
  embeddingDimension: number;
  modelVersion: string;
  status: EnrollmentStatus;
  createdAt: string;
}

export interface FaceCheckResult {
  accepted: boolean;
  message?: string;
  faceCount: number;
  landmarks?: number[][];
}
