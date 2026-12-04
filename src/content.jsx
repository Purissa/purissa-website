import { createContext, useContext, useEffect, useState } from 'react';
import defaults from './data/imageDefaults.json';
import legacyEvent from './data/legacyEvent.json';
import {
  defaultContent,
  validateContent,
  visibleContent,
} from './contentModel.js';
const fallback = defaultContent(defaults, legacyEvent);
const ContentContext = createContext(visibleContent(fallback));
export function ContentProvider({ children, local = false }) {
  const [content, setContent] = useState(visibleContent(fallback));
  useEffect(() => {
    let active = true,
      controller;
    async function load() {
      try {
        let data;
        if (import.meta.env.MODE === 'admin' && local) {
          const { snapshot } = await import('./local/editorSession.js');
          data = snapshot();
        } else {
          const origin = import.meta.env.VITE_MEDIA_ORIGIN;
          const url = origin
            ? new URL('/site/content.json', origin)
            : new URL(
                import.meta.env.BASE_URL + 'site/content.json',
                window.location.origin,
              );
          if (origin && url.protocol !== 'https:')
            throw new Error('HTTPS media origin required');
          controller?.abort();
          controller = new AbortController();
          const response = await fetch(url, {
            cache: 'no-store',
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('Content unavailable');
          const text = await response.text();
          if (text.length > 8 * 1024 * 1024)
            throw new Error('Content too large');
          data = validateContent(JSON.parse(text), url.origin);
        }
        if (active && data) setContent(visibleContent(data));
      } catch (error) {
        if (error.name !== 'AbortError')
          console.warn('Using the last available Purissa content.');
      }
    }
    load();
    const timer = local
      ? null
      : setInterval(() => {
          if (!document.hidden) load();
        }, 60000);
    window.addEventListener('focus', load);
    window.addEventListener('purissa:content-saved', load);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener('purissa:content-saved', load);
    };
  }, [local]);
  return (
    <ContentContext.Provider value={content}>
      {children}
    </ContentContext.Provider>
  );
}
export const useContent = () => useContext(ContentContext);
export const useGeneralImage = (id) =>
  useContent().images.find((i) => i.id === id) ||
  defaults.find((i) => i.id === id);
export function contentSaved() {
  window.dispatchEvent(new Event('purissa:content-saved'));
}
