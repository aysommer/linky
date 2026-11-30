import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';

import '@xyflow/react/dist/style.css';

import { App } from './App';
import { applySystemTheme } from './system-theme';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Missing application root');
}

const stopThemeSync = applySystemTheme();
import.meta.hot?.dispose(stopThemeSync);

createRoot(root).render(
  <StrictMode>
    <ChakraProvider value={defaultSystem}>
      <App />
    </ChakraProvider>
  </StrictMode>,
);
