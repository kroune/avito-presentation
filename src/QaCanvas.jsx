import React from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { generateNKeysBetween } from 'fractional-indexing';
import sceneSource from '../architecture.excalidraw?raw';

window.EXCALIDRAW_ASSET_PATH = new URL('./', window.location.href).href;

const scene = JSON.parse(sceneSource);

// The source predates Excalidraw's fractional indices for bound arrow labels.
// Rebuild them in canvas order while keeping each label above its container.
const boundTexts = new Map();
for (const element of scene.elements) {
  if (element.containerId) {
    const texts = boundTexts.get(element.containerId) || [];
    texts.push(element);
    boundTexts.set(element.containerId, texts);
  }
}
const orderedElements = [];
for (const element of scene.elements) {
  if (element.containerId) continue;
  orderedElements.push(element, ...(boundTexts.get(element.id) || []));
}
const indices = generateNKeysBetween(null, null, orderedElements.length);
const elements = orderedElements.map((element, index) => ({ ...element, index: indices[index] }));

export default function QaCanvas() {
  return (
    <Excalidraw
      initialData={{
        elements,
        files: scene.files,
        appState: {
          ...scene.appState,
          viewBackgroundColor: '#ffffff',
          zoom: { value: 0.3 },
        },
        scrollToContent: true,
      }}
      UIOptions={{
        canvasActions: {
          toggleTheme: false,
        },
      }}
    />
  );
}
