import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/style.css';
import './styles/ai-chat.css';
import App from './App.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { DataProvider } from './contexts/DataContext.jsx';
import { LanguageProvider } from './contexts/LanguageContext.jsx';
import { UIProvider } from './contexts/UIContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <DataProvider>
        <AuthProvider>
          <LanguageProvider>
            <UIProvider>
              <App />
            </UIProvider>
          </LanguageProvider>
        </AuthProvider>
      </DataProvider>
    </BrowserRouter>
  </StrictMode>,
);
