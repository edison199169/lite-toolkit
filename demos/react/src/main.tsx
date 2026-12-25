import React from 'react';
import { createRoot } from 'react-dom/client';
import { LiteStudio } from 'lite-toolkit-react';
import 'lite-toolkit-react/style.css';

function App() {
  return (
    <LiteStudio
      theme="dark"
      githubUrl="https://github.com/edison199169/lite-toolkit"
      concurrency={3}
      defaultOptions={{
        mode: 'target',
        targetBytes: 500 * 1024,
        format: 'auto',
        resize: { maxEdge: 1920 }
      }}
    />
  );
}

createRoot(document.querySelector('#root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
