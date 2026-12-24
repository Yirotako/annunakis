import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './index.css';

// Regreso desde Mercado Pago: llega como ?mp=…&n=…&t=… ANTES del "#". Lo pasamos a la ruta por hash.
const q = new URLSearchParams(window.location.search);
if (q.get('mp') && q.get('n')) {
  const keep = new URLSearchParams({ n: q.get('n')!, mp: q.get('mp')!, ...(q.get('t') ? { t: q.get('t')! } : {}) });
  window.history.replaceState(null, '', `${window.location.pathname}#/pedido/confirmacion?${keep.toString()}`);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter><App /></HashRouter>
  </React.StrictMode>,
);
