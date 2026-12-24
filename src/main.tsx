import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AccountDeletion} from './components/AccountDeletion.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname.replace(/\/$/,'') === '/account-deletion' ? <AccountDeletion /> : <App />}
  </StrictMode>,
);
