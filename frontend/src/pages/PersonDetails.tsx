import { useState } from 'react';
import type { Person } from '../types';

function value(text?: string) {
  return text?.trim() || '';
}

function addressValue(text?: string) {
  const current = value(text);
  const normalized = current.replace(/\s+/g, ' ').trim();
  const repeated = normalized.match(/^(.+?)\s+\1$/);
  if (repeated?.[1]) return repeated[1].trim();
  return current;
}

function displayDate(valueText: string) {
  const date = new Date(valueText);
  if (Number.isNaN(date.getTime())) return valueText;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

export function PersonDetailsPage({ person, onBack, onSave }: { person: Person; onBack: () => void; onSave: (person: Person) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(person);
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
        <button className="details-edit" type="button" onClick={() => {
          if (editing) { onSave(draft); setEditing(false); }
          else { setDraft(person); setEditing(true); }
        }}>{editing ? 'Save' : 'Edit'}</button>
      </div>
      <img className="details-photo" src={person.imageUrl} alt="Face record" />
      {editing ? (
        <div className="details-edit-grid" data-form-type="other">
          {[fields.slice(0, 5), fields.slice(5)].map((column, columnIndex) => (
            <div className="details-edit-column" key={columnIndex}>
              {column.map(([field, label]) => (
                <label key={field} className={`details-input-wrap${field === 'address' ? ' address-field' : ''}`}>
                  <span>{label}:</span>
                  {field === 'address' ? (
                    <textarea
                      rows={1}
                      autoComplete="off"
                      data-form-type="other"
                      value={addressValue(String(draft[field] ?? ''))}
                      ref={(element) => {
                        if (element) {
                          element.style.height = 'auto';
                          element.style.height = `${element.scrollHeight}px`;
                        }
                      }}
                      onChange={(event) => setField(field, event.target.value)}
                      onFocus={(event) => {
                        const target = event.currentTarget;
                        target.setSelectionRange(target.value.length, target.value.length);
                      }}
                      onMouseDown={(event) => {
                        const target = event.currentTarget;
                        event.preventDefault();
                        target.focus();
                        target.setSelectionRange(target.value.length, target.value.length);
                      }}
                      onSelect={(event) => {
                        const target = event.currentTarget;
                        if (target.selectionStart !== target.selectionEnd) {
                          target.setSelectionRange(target.selectionEnd, target.selectionEnd);
                        }
                      }}
                      onInput={(event) => {
                        const target = event.currentTarget;
                        target.style.height = 'auto';
                        target.style.height = `${target.scrollHeight}px`;
                      }}
                    />
                  ) : (
                    <input autoComplete="off" data-form-type="other" value={String(draft[field] ?? (field === 'statusText' ? draft.status : ''))} onChange={(event) => setField(field, event.target.value)} />
                  )}
                </label>
              ))}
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
          <p><span>Address:</span> {value(person.address)}</p>
          <p><span>ID Number:</span> {value(person.idNumber)}</p>
          <p><span>Status:</span> <strong className="details-value-blue">{value(person.statusText || person.status)}</strong></p>
          <p><span>Date:</span> <strong className="details-value-blue">{displayDate(person.createdAt)}</strong></p>
        </div>
      )}
    </section>
  );
}
