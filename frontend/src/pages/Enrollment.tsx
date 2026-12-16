import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Field } from '../components/Field';
import { validateFaceInBrowser } from '../face/retinaface';
import type { Person } from '../types';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image.'));
    reader.readAsDataURL(file);
  });
}

interface Props { initialFile?: File | null; pendingId?: string | null; onBack: () => void | Promise<void>; onComplete: (person: Person) => void | Promise<void>; }

export function EnrollmentPage({ initialFile, pendingId, onBack, onComplete }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', middleName: '', age: '', gender: '', address: '', idNumber: '', statusText: '', otherOne: '', otherTwo: '' });
  const processedFileRef = useRef<File | null>(null);
  const previewUrlRef = useRef('');

  const replacePreview = (nextFile: File | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = nextFile ? URL.createObjectURL(nextFile) : '';
    setPreview(previewUrlRef.current);
  };

  useEffect(() => {
    if (initialFile && processedFileRef.current !== initialFile) {
      processedFileRef.current = initialFile;
      setFile(initialFile);
      replacePreview(initialFile);
    }
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    };
  }, [initialFile]);

  const processFile = async (chosen: File) => {
    setError(''); setFile(chosen); replacePreview(chosen); setChecking(true);
    const result = await validateFaceInBrowser(chosen);
    setChecking(false);
    if (!result.accepted) { setFile(null); replacePreview(null); setError(result.message ?? 'Something went wrong. Please upload another file.'); }
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    await processFile(chosen);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const hasFieldValue = Object.values(form).some((field) => field.trim().length > 0);
    if (!hasFieldValue) {
      setError('Enter at least one value before adding the record.');
      return;
    }
    if (!file || !preview) { setError('Please upload a face image first.'); return; }
    const imageUrl = await fileToDataUrl(file);
    const person: Person = {
      id: crypto.randomUUID(), ...form, imageUrl, embeddingDimension: 512,
      modelVersion: 'adaface-ir101-webface12m', status: form.statusText, createdAt: new Date().toISOString(),
    };
    onComplete(person);
  };

  return (
    <section className="page enrollment-page">
      <div className="enrollment-toolbar">
        <button className="back-button icon-only" aria-label="Go back" onClick={() => { console.clear(); void onBack(); }}>←</button>
        <button className="add-button" type="submit" form="person-form">Add</button>
      </div>
      <div className="enrollment-grid">
        {preview && (
          <div className="enrollment-preview" aria-label="Selected face image">
            <img src={preview} alt="Selected face" />
          </div>
        )}
        <form id="person-form" className="details-form" onSubmit={submit}>
          {checking && <p className="status-message">Checking face…</p>}
          {error && <p className="error-message" role="alert">{error}</p>}
          <div className="field-grid">
            <Field label="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            <Field label="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            <Field label="Middle name" value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} />
            <Field label="Age" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
            <Field label="Gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} />
            <Field label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Field label="ID Number" value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} />
            <Field label="Status" value={form.statusText} onChange={(e) => setForm({ ...form, statusText: e.target.value })} />
            <Field label="Other" value={form.otherOne} onChange={(e) => setForm({ ...form, otherOne: e.target.value })} />
            <Field label="Other" value={form.otherTwo} onChange={(e) => setForm({ ...form, otherTwo: e.target.value })} />
          </div>
        </form>
      </div>
    </section>
  );
}
