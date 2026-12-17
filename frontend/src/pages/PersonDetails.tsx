import { useState } from 'react';
import type { Person } from '../types';

function value(text?: string) {
  return text?.trim() || '';
}

// Collapses an address that was accidentally duplicated ("X X" -> "X").
// Applied once when entering edit mode, not on every keystroke, so it
// never eats text while the user is typing.
function dedupeAddress(text?: string) {
  const current = value(text);
  const normalized = current.replace(/\s+/g, ' ').trim();
  const words = normalized.split(' ');
  for (let split = 1; split <= Math.floor(words.length / 2); split += 1) {
    const first = words.slice(0, split).join(' ');
    const second = words.slice(split).join(' ');
    if (first === second) return first;
  }
  return current;
}

function displayDate(valueText: string) {
  const date = new Date(valueText);
  if (Number.isNaN(date.getTime())) return valueText;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

function autoGrow(element: HTMLTextAreaElement | null) {
  if (!element) return;
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
}

export function PersonDetailsPage({ person, onBack, onSave, onDelete }: { person: Person; onBack: () => void; onSave: (person: Person) => Promise<void>; onDelete: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(person);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const setField = (field: keyof Person, valueText: string) => setDraft((current) => ({ ...current, [field]: valueText }));
  const fields: Array<[keyof Person, string]> = [
    ['firstName', 'First name'], ['lastName', 'Last name'], ['middleName', 'Middle name'],
    ['age', 'Age'], ['gender', 'Gender'], ['address', 'Address'], ['idNumber', 'ID Number'],
    ['statusText', 'Status'], ['otherOne', 'Other'],
  ];

  return (
    <section className="page details-page">
      <div className="details-toolbar">
        <button className="details-back" onClick={onBack} aria-label="Back to System Log">←</button>
        <button className="details-edit" type="button" disabled={saving} onClick={async () => {
          if (editing) {
            setSaving(true); setSaveError('');
            try { await onSave({ ...draft, address: dedupeAddress(draft.address) }); setEditing(false); }
            catch (error) { setSaveError(error instanceof Error ? error.message : 'Unable to save this person.'); }
            finally { setSaving(false); }
          }
          else { setDraft({ ...person, address: dedupeAddress(person.address) }); setEditing(true); }
        }}>{saving ? 'Saving…' : editing ? 'Save' : 'Edit'}</button>
      </div>
      <img className="details-photo" src={person.imageUrl} alt="Face record" />
      {editing ? (
        <div className="details-edit-grid" data-form-type="other">
          {saveError && <p className="details-action-error" role="alert">{saveError}</p>}
          {[fields.slice(0, 5), fields.slice(5)].map((column, columnIndex) => (
            <div className="details-edit-column" key={columnIndex}>
              {column.map(([field, label]) => (
                <label key={field} className={`details-input-wrap${field === 'address' ? ' address-field' : ''}`}>
                  <span>{label}:</span>
                  {field === 'address' ? (
                    <textarea
                      rows={1}
                      name="record-location"
                      autoComplete="off"
                      data-form-type="other"
                      data-1p-ignore
                      data-lpignore="true"
                      value={String(draft[field] ?? '')}
                      ref={autoGrow}
                      onChange={(event) => setField(field, event.target.value)}
                      onInput={(event) => autoGrow(event.currentTarget)}
                    />
                  ) : (
                    <input
                      name={`record-${String(field)}`}
                      autoComplete="off"
                      data-form-type="other"
                      data-1p-ignore
                      data-lpignore="true"
                      value={String(draft[field] ?? (field === 'statusText' ? draft.status : ''))}
                      onChange={(event) => setField(field, event.target.value)}
                    />
                  )}
                </label>
              ))}
              {columnIndex === 1 && (
                <>
                  <button className="details-delete" type="button" disabled={deleting} onClick={async () => {
                    setDeleting(true);
                    setDeleteError('');
                    try {
                      await onDelete();
                    } catch (error) {
                      console.error(error);
                      setDeleteError(error instanceof Error ? error.message : 'Unable to delete this person.');
                    } finally {
                      setDeleting(false);
                    }
                  }}>{deleting ? 'Deleting…' : 'Delete Data'}</button>
                  {deleteError && <p className="details-action-error" role="alert">{deleteError}</p>}
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="details-fields">
          <p><span>First name:</span> {value(person.firstName)}</p>
          <p><span>Last name:</span> {value(person.lastName)}</p>
          <p><span>Middle name:</span> {value(person.middleName)}</p>
          <p><span>Gender:</span> {value(person.gender)}</p>
          <p><span>Age:</span> {value(person.age)}</p>
          <p><span>Address:</span> {dedupeAddress(person.address)}</p>
          <p><span>ID Number:</span> {value(person.idNumber)}</p>
          <p><span>Status:</span> <strong className="details-value-blue">{value(person.statusText || person.status)}</strong></p>
          {(value(person.otherOne) || value(person.otherTwo)) && (
            <>
              <p><span>Other:</span> {value(person.otherOne)}</p>
              {value(person.otherTwo) && <p><span>Other:</span> {value(person.otherTwo)}</p>}
            </>
          )}
          <p><span>Date:</span> <strong className="details-value-blue">{displayDate(person.createdAt)}</strong></p>
        </div>
      )}
    </section>
  );
}
