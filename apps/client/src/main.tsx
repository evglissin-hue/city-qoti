import '@fontsource/alegreya/latin-400.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/sansita/latin-400.css';
import '@fontsource/sansita/latin-700.css';
import { render } from 'preact';
import { App } from './app/App';
import { installCrashHandlers } from './app/crash';
import { CrashBoundary, CrashCard } from './ui/CrashCard';
import { applyStoredSettings } from './ui/settings';
import './ui/theme.css';
import './ui/styles/shell';

installCrashHandlers();
applyStoredSettings();
render(
  <>
    <CrashBoundary>
      <App />
    </CrashBoundary>
    <CrashCard />
  </>,
  document.getElementById('app')!,
);
