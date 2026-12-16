import type { Person } from '../types';

function display(value?: string, fallback = '') {
  return value?.trim() || fallback;
}

function shortAddress(value?: string) {
  const address = display(value);
  return address.length > 40 ? `${address.slice(0, 40).trimEnd()}…` : address;
}

function displayDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

export function SystemLogPage({
  persons,
  onSelect,
}: {
  persons: Person[];
  onSelect: (person: Person) => void;
}) {
  return (
    <section className="page system-log-page log-page">
      {persons.length > 0 ? (
        <div className="record-list">
          {persons.map((person) => {
            const fullName = [person.firstName, person.middleName, person.lastName]
              .filter(Boolean)
              .join(' ') || 'Unnamed person';

            return (
              <button
                className="record-row"
                key={person.id}
                onClick={() => onSelect(person)}
                aria-label={`Open record for ${fullName}`}
              >
                <img className="record-thumbnail" src={person.imageUrl} alt="" />

                <div className="record-column record-name-column">
                  <p><span className="record-label">First name:</span> {display(person.firstName)}</p>
                  <p><span className="record-label">Last name:</span> {display(person.lastName)}</p>
                  <p><span className="record-label">Middle name:</span> {display(person.middleName)}</p>
                </div>

                <div className="record-column record-detail-column">
                  <p><span className="record-label">Gender:</span> {display(person.gender)}</p>
                  <p><span className="record-label">Age:</span> {display(person.age)}</p>
                  <p title={person.address || undefined}>
                    <span className="record-label">Address:</span> {shortAddress(person.address)}
                  </p>
                </div>

                <div className="record-column record-id-column">
                  <p><span className="record-label">ID Number:</span> {display(person.idNumber)}</p>
                  <p><span className="record-label">Status:</span> <strong className="details-value-blue">{display(person.statusText || person.status)}</strong></p>
                  {(display(person.otherOne) || display(person.otherTwo)) && (
                    <>
                      <p><span className="record-label">Other:</span> {display(person.otherOne)}</p>
                      {display(person.otherTwo) && <p><span className="record-label">Other:</span> {display(person.otherTwo)}</p>}
                    </>
                  )}
                </div>

                <time className="record-date" dateTime={person.createdAt}>
                  Date: {displayDate(person.createdAt)}
                </time>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
