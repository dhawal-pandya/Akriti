import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GalleryApp } from './GalleryApp';
import '../index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <GalleryApp />
  </StrictMode>,
);
