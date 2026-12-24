import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ChildSafety} from './components/ChildSafety.tsx';
import {PrivacyNotice} from './components/PrivacyNotice.tsx';
import {CommunityRulesPage} from './components/CommunityRules.tsx';
import {AccountDeletion} from './components/AccountDeletion.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname.replace(/\/$/,'') === '/account-deletion' ? <AccountDeletion /> : window.location.pathname.replace(/\/$/,'') === '/community-rules' ? <CommunityRulesPage /> : window.location.pathname.replace(/\/$/,'') === '/privacy' ? <PrivacyNotice /> : window.location.pathname.replace(/\/$/,'') === '/child-safety' ? <ChildSafety /> : <App />}
  </StrictMode>,
);

// A production HTTPS install gets a generic offline notice, not cached private data.
if(import.meta.env.PROD && location.protocol==='https:' && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>{void navigator.serviceWorker.register('/sw.js').catch(()=>{});});
}
