import React from 'react';
import ReactDOM from 'react-dom/client';
import './i18n/index'; // initialise i18next before render
import './styles/globals.css';
import './styles/dyslexia.css';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
