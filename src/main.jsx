import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import PixelTracking from './components/PixelTracking.jsx';
import { ContentProvider } from './content.jsx';
import './styles.css';
import './react.css';
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ContentProvider>
        <App />
        <PixelTracking />
      </ContentProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
