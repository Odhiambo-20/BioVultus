import { useEffect, useMemo, useState } from 'react';
import './styles.css';
import { HomePage } from './pages/Home';
import { EnrollmentPage } from './pages/Enrollment';
import { SystemLogPage } from './pages/SystemLog';
import { PersonDetailsPage } from './pages/PersonDetails';
import { SettingsPage } from './pages/Settings';
import { SearchPage } from './pages/Search';
import { validateFaceInBrowser } from './face/retinaface';
import { apiClient } from './services/apiClient';
import type { Person, Route } from './types';

const demoPersons: Person[] = [];

export default function App() {
  const [route, setRoute] = useState<Route>('home');
  const [persons, setPersons] = useState<Person[]>(demoPersons);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selectedLandmarks, setSelectedLandmarks] = useState<number[][] | null>(null);

  useEffect(() => {
    document.title = 'BioVultus';
  }, []);

  useEffect(() => {
    let cancelled = false;

    apiClient.listPersons()
      .then((storedPersons) => {
        if (!cancelled) setPersons(storedPersons);
      })
      .catch((error) => {
        // Keep the current in-memory records visible if the API is temporarily
        // unavailable; a refresh must not make persisted records disappear.
        console.error('Unable to load persons from the server.', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (route !== 'system-log') return;

    let cancelled = false;
    const refreshPersons = () => {
      apiClient.listPersons()
        .then((storedPersons) => {
          if (!cancelled) setPersons(storedPersons);
        })
        .catch((error) => console.error('Unable to refresh persons from the server.', error));
    };

    refreshPersons();
    const refreshTimer = window.setInterval(refreshPersons, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, [route]);

  const navigate = (nextRoute: Route) => {
    setSelectedPerson(null);
    if (nextRoute === 'home') {
      setUploadLoading(false);
      setUploadError('');
    }
    setRoute(nextRoute);
  };

  const addPerson = (person: Person) => {
    setPersons((current) => [person, ...current]);
    setSelectedPerson(person);
    setRoute('system-log');
  };

  const updatePerson = async (updated: Person) => {
    await apiClient.updatePerson(updated.id, {
      firstName: updated.firstName ?? '', lastName: updated.lastName ?? '', middleName: updated.middleName ?? '',
      age: updated.age ?? '', gender: updated.gender ?? '', address: updated.address ?? '',
      idNumber: updated.idNumber ?? '', status: updated.statusText ?? updated.status ?? '',
      otherOne: updated.otherOne ?? '', otherTwo: updated.otherTwo ?? '',
    });
    setPersons((current) => current.map((person) => person.id === updated.id ? updated : person));
    setSelectedPerson(null);
    setRoute('system-log');
  };

  const deletePerson = async (personId: string) => {
    await apiClient.deletePerson(personId);
    setPersons((current) => current.filter((person) => person.id !== personId));
    setSelectedPerson(null);
    setRoute('system-log');
  };

  const page = useMemo(() => {
    if (route === 'enrollment') {
      return <EnrollmentPage initialFile={selectedFile} pendingId={pendingId} onBack={async () => { if (pendingId) await apiClient.deletePending(pendingId); setPendingId(null); setSelectedFile(null); setSelectedLandmarks(null); setUploadLoading(false); navigate('home'); }} onComplete={async (person) => {
        if (!selectedFile || !selectedLandmarks) return;

        const optimisticPerson: Person = {
          ...person,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          embeddingDimension: 512,
        };
        addPerson(optimisticPerson);

        const saved = await apiClient.commitPerson(selectedFile, selectedLandmarks, {
          firstName: person.firstName,
          lastName: person.lastName,
          middleName: person.middleName ?? '',
          age: person.age ?? '',
          gender: person.gender ?? '',
          address: person.address ?? '',
          idNumber: person.idNumber ?? '',
          status: person.statusText ?? '',
          otherOne: person.otherOne ?? '',
          otherTwo: person.otherTwo ?? '',
        });
        const savedPerson = { ...optimisticPerson, id: saved.person_id, createdAt: saved.created_at, embeddingDimension: saved.embedding_dimension };
        setPersons((current) => current.map((entry) => entry.id === optimisticPerson.id ? savedPerson : entry));
        setSelectedPerson(savedPerson);
        if (pendingId) await apiClient.deletePending(pendingId);
        setPendingId(null);
        setSelectedFile(null);
        setSelectedLandmarks(null);
      }} />;
    }
    if (route === 'system-log') {
      return (
        <SystemLogPage
          persons={persons}
          onSelect={(person) => {
            setSelectedPerson(person);
            setRoute('person-details');
          }}
        />
      );
    }
    if (route === 'person-details' && selectedPerson) {
  return <PersonDetailsPage person={selectedPerson} onBack={() => navigate('system-log')} onSave={updatePerson} onDelete={() => deletePerson(selectedPerson.id)} />;
    }
    if (route === 'settings') return <SettingsPage />;
    if (route === 'search') return <SearchPage />;
    return <HomePage loading={uploadLoading} error={uploadError} onFileSelected={async (file) => {
      setUploadError('');
      setUploadLoading(true);
      const result = await validateFaceInBrowser(file);
      if (!result.accepted) {
        setUploadLoading(false);
        setUploadError(result.message ?? 'No face was detected. Please upload another file.');
        return;
      }
      try {
        const pending = await apiClient.createPending(file, { points: result.landmarks ?? [] });
        setPendingId(pending.pending_id);
        setSelectedLandmarks(result.landmarks ?? null);
      } catch (error) {
        setUploadLoading(false);
        setUploadError(error instanceof Error ? error.message : 'Could not create pending enrollment.');
        return;
      }
      setSelectedFile(file);
      setRoute('enrollment');
    }} />;
  }, [pendingId, persons, route, selectedFile, selectedPerson, uploadError, uploadLoading]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">BioVultus</div>
      </aside>
      <main className="main-content">
        {route !== 'enrollment' && route !== 'person-details' && (
          <nav className="top-nav" aria-label="Main navigation">
            <button className={route === 'home' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('home')}>Home</button>
            <button className={route === 'system-log' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('system-log')}>System Log</button>
            <button className={route === 'settings' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('settings')}>Settings</button>
            <button className={route === 'search' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('search')}>Search</button>
          </nav>
        )}
        {page}
      </main>
    </div>
  );
}

