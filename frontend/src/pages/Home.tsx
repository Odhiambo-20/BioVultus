import { ChangeEvent } from 'react';
import { LoadingButton } from '../components/LoadingButton';

export function HomePage({ onFileSelected, loading, error }: { onFileSelected: (file: File) => void | Promise<void>; loading: boolean; error: string }) {
  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onFileSelected(file);
    event.target.value = '';
  };

  return (
    <section className="page home-page">
      <div className="home-card">
        {error && <p className="upload-error" role="alert">{error}</p>}
        <LoadingButton className="upload-data-button" loading={loading} onClick={() => document.getElementById('home-file-input')?.click()}>Upload Data</LoadingButton>
        <input id="home-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} hidden />
      </div>
    </section>
  );
}
