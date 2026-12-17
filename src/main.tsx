import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../ai-saas-source/fronted/src/App';
import '../ai-saas-source/fronted/src/gy/gy.css';
import '../ai-saas-source/fronted/src/gy/theme-a.css';

// First entry on "/" opens directly onto "/home" to match http://guangyingyunai.com/home;
// in-app navigation to "/" (项目) continues working normally.
try {
  if (window.location.pathname === '/' && !window.location.search && !sessionStorage.getItem('gy-live-booted')) {
    sessionStorage.setItem('gy-live-booted', '1');
    window.history.replaceState(null, '', '/home');
  }
} catch {
  // ignore storage errors in restricted iframes
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
