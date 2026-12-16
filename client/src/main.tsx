import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import { App } from './app/App';

async function bootstrap() {
  // Strictly enabled ONLY in isolated '--mode preview' builds.
  // Dead-code eliminated completely from production '/chit/' builds by Vite/Rollup.
  if (import.meta.env.MODE === 'preview') {
    const { installPreviewDemoInterceptor } = await import('./preview/previewDemoInterceptor');
    installPreviewDemoInterceptor();
  }

  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root element #root not found');
  }

  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
