# BioVultus Frontend

BioVultus is a secure biometric enrollment and records-management interface for authorized government and institutional use. The frontend provides image upload, in-browser face detection, enrollment metadata capture, system-log review, person details, and controlled record editing.

## Scope

The frontend is responsible for:

- Selecting JPEG, PNG, and WebP face images.
- Running RetinaFace validation in the browser before enrollment.
- Capturing identity and administrative metadata.
- Displaying enrolled records in the System Log.
- Opening person details from any record row.
- Editing and saving record metadata.
- Communicating with the BioVultus API over HTTPS.

Biometric embeddings, encrypted photographs, persistent metadata, authorization, audit records, and database storage are handled by the BioVultus backend. The frontend is not the source of truth for stored records.

## Technology

- React and TypeScript
- Vite
- Inter font
- ONNX Runtime Web
- RetinaFace browser-side validation
- AdaFace-compatible backend embedding service

## Requirements

- Node.js 20 or later
- npm
- A modern browser with WebAssembly support
- HTTPS in production
- Access to a compatible BioVultus API

Production browser inference requires cross-origin isolation and the appropriate COOP/COEP response headers.

## Project structure

```text
frontend/
├── src/components/       Reusable UI components
├── src/face/             Browser-side RetinaFace processing
├── src/pages/            Application screens
├── src/services/         API client
├── src/types/            Shared TypeScript types
├── src/App.tsx           Application routing and state
└── src/styles.css        Global styling and layout
```

## Local development

```bash
npm ci
npm run dev
```

Create `frontend/.env.local` when a local API is required:

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

For production, use the configured reverse-proxy path:

```env
VITE_API_BASE_URL=/api
```

Never put passwords, private keys, database credentials, encryption keys, or service tokens in frontend environment variables. `VITE_` values are exposed to the browser.

## Production build

```bash
npm ci
npm run build
```

The compiled application is written to `frontend/dist/`. Preview it with:

```bash
npm run preview
```

Deployment must not proceed if the build fails.

## Deployment

Production deployment should use the approved source-control and CI/CD pipeline. Do not manually edit the live frontend directory.

```bash
git status
npm ci
npm run build
git add .
git commit -m "Describe the frontend change"
git push origin main
```

The deployment pipeline should publish `dist/`, preserve the previous release, validate the web-server configuration, and provide a recoverable rollback path.

After deployment:

```bash
curl -I https://biovultus.wrytte.com/
```

Verify `200 OK`, then hard-refresh the browser and confirm:

- `crossOriginIsolated` is `true`.
- RetinaFace initializes without runtime errors.
- System Log, enrollment, Back, details, and edit workflows work.

## User workflows

### Enrollment

1. Select an image using **Upload Data**.
2. RetinaFace validates it in the browser.
3. The frontend creates a temporary pending enrollment.
4. The application moves directly to the enrollment form.
5. Enter metadata and select **Add**.

Selecting Back before completion requests deletion of the pending encrypted image, temporary embedding, and pending database record through the backend.

### System Log and details

The System Log displays enrolled records. Selecting the avatar or any information in a row opens the person-details view.

### Editing

Select **Edit** to edit and **Save** to persist metadata. The edit form is arranged as follows:

Left column: First name, Last name, Middle name, Age, Gender.

Right column: Address, ID Number, Status, Other.

Address fields support multiline content and expand independently.

## API expectations

The frontend uses endpoints under the configured API base URL:

```text
POST   /enrollments/pending
DELETE /enrollments/pending/{pending_id}
POST   /enrollments
GET    /persons
GET    /persons/{person_id}/full
```

The full-person endpoint returns metadata, embedding values, model details, and encrypted-image path/hash metadata. It does not return decrypted image bytes in JSON.

## Security and privacy

Biometric data is sensitive personal data. Production operators must use HTTPS, restrict access to authorized personnel, avoid logging images or embeddings, never commit secrets, preserve audit logs, apply least privilege, and follow applicable government data-protection, retention, access-control, and incident-response requirements.

JSON exports containing embeddings must be treated as highly sensitive. The frontend must not bypass backend authorization or retention controls.

## Troubleshooting

If browser inference fails, verify HTTPS and these headers:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Then run:

```js
crossOriginIsolated
```

Expected result:

```text
true
```

If the System Log is empty, verify `VITE_API_BASE_URL`, API reachability, and that frontend and API use the same production environment.

Every production change should be traceable to a reviewed commit, successful build, deployment record, and post-deployment verification.
