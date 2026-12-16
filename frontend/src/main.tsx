import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { preloadRetinaFace } from './face/retinaface';

// Warm the shared RetinaFace session before React mounts. This is silent and
// keeps the existing UI unchanged while initialization runs in the background.
preloadRetinaFace();

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
