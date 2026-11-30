import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';

import '@xyflow/react/dist/style.css';

import { App } from './app/App';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Missing application root');
}


createRoot(root).render(
  <StrictMode>
    <ChakraProvider value={defaultSystem}>
      <App />
    </ChakraProvider>
  </StrictMode>,
);
