import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ContentProvider } from './content.jsx';
import LocalAdmin from './local/LocalAdmin.jsx';
import './styles.css';
import './react.css';
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ContentProvider local>
        <LocalAdmin />
      </ContentProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
