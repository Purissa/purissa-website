import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import MarketingConsent from './components/MarketingConsent.jsx';
import { ContentProvider } from './content.jsx';
import './styles.css';
import './react.css';
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ContentProvider>
        <App />
        <MarketingConsent />
      </ContentProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
