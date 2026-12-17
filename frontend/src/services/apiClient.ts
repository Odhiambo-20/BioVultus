import type { Person } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';

function resolveImageUrl(value: unknown): string {
  const imageUrl = String(value ?? '');
  if (!imageUrl) return '';
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${imageUrl.startsWith('/') ? imageUrl : `/${imageUrl}`}`;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    credentials: 'include',
  });
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return response.json() as Promise<T>;
}

export const apiClient = {
  async createPending(file: File, landmarks: { points: number[][] }): Promise<{ pending_id: string }> {
    const form = new FormData(); form.append('image', file); form.append('landmarks', JSON.stringify(landmarks));
    const response = await fetch(`${API_BASE_URL}/enrollments/pending`, { method: 'POST', body: form, credentials: 'include' });
    if (!response.ok) throw new Error(`Pending enrollment failed with status ${response.status}`);
    return response.json() as Promise<{ pending_id: string }>;
  },
  async deletePending(pendingId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/enrollments/pending/${pendingId}`, { method: 'DELETE', credentials: 'include' });
    if (!response.ok) throw new Error(`Pending deletion failed with status ${response.status}`);
  },
  async deletePerson(personId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/persons/${encodeURIComponent(personId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) throw new Error(`Person deletion failed with status ${response.status}`);
  },
  async updatePerson(personId: string, person: Record<string, string>): Promise<Person> {
    return request<Person>(`/persons/${encodeURIComponent(personId)}`, {
      method: 'PUT',
      body: JSON.stringify(person),
    });
  },
  async listPersons(): Promise<Person[]> {
    const records = await request<Array<Record<string, unknown>>>('/persons');
    return records.map((record) => ({
      id: String(record.person_id ?? record.id ?? ''),
      firstName: String(record.first_name ?? record.firstName ?? ''),
      lastName: String(record.last_name ?? record.lastName ?? ''),
      middleName: String(record.middle_name ?? record.middleName ?? ''),
      age: String(record.age ?? ''),
      gender: String(record.gender ?? ''),
      address: String(record.address ?? ''),
      idNumber: String(record.id_number ?? record.idNumber ?? ''),
      statusText: String(record.status ?? record.statusText ?? ''),
      otherOne: String(record.other_one ?? record.otherOne ?? ''),
      otherTwo: String(record.other_two ?? record.otherTwo ?? ''),
      imageUrl: resolveImageUrl(record.image_url ?? record.imageUrl),
      embeddingDimension: Number(record.embedding_dimension ?? 512),
      modelVersion: String(record.model_version ?? ''),
      status: String(record.status ?? ''),
      createdAt: String(record.created_at ?? record.createdAt ?? ''),
    }));
  },
  async commitEnrollment(payload: FormData): Promise<Person> {
    const response = await fetch(`${API_BASE_URL}/enrollments`, { method: 'POST', body: payload, credentials: 'include' });
    if (!response.ok) throw new Error(`Enrollment failed with status ${response.status}`);
    return response.json() as Promise<Person>;
  },
  async commitPerson(file: File, landmarks: number[][], person: Record<string, string>) {
    const form = new FormData(); form.append('image', file); form.append('landmarks', JSON.stringify({ points: landmarks })); form.append('person_data', JSON.stringify(person));
    const response = await fetch(`${API_BASE_URL}/enrollments`, { method: 'POST', body: form, credentials: 'include' });
    if (!response.ok) throw new Error(`Enrollment failed with status ${response.status}`);
    return response.json() as Promise<{ person_id: string; created_at: string; embedding_dimension: number }>;
  },
};
