import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              borderRadius: '14px',
              background: '#0b2420',
              color: '#f8fafc',
              fontSize: '13px',
              fontWeight: 600,
              padding: '11px 14px',
              boxShadow: '0 12px 30px rgba(8, 47, 42, 0.22)',
            },
            success: { iconTheme: { primary: '#bef264', secondary: '#0b2420' } },
            error: { iconTheme: { primary: '#fb7185', secondary: '#0b2420' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
