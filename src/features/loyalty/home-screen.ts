import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { browser } from '@/lib/browser';

/**
 * La tarjeta como ícono en la pantalla de inicio del teléfono.
 *
 * - **Android (Chrome y derivados):** con un manifest, el navegador avisa con `beforeinstallprompt`
 *   que se puede instalar y deja abrir su diálogo desde un botón nuestro. El ícono abre `/card`, que
 *   muestra la tarjeta guardada en el teléfono (comparte el almacenamiento con el navegador).
 * - **iPhone y iPad:** Apple no deja hacerlo desde un botón: solo se pueden mostrar los pasos. Ahí
 *   **no va el manifest**: su `start_url` reemplazaría al link actual, y el ícono de iOS no comparte
 *   el almacenamiento de Safari, así que tiene que guardar el link con el token.
 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setInstallPrompt(event: InstallPromptEvent | null): void {
  installPrompt = event;
  listeners.forEach((listener) => {
    listener();
  });
}

// A nivel de módulo: el evento llega una sola vez y puede caer entre dos montajes.
window.addEventListener('beforeinstallprompt', (event) => {
  // Sin el cartel propio del navegador: se ofrece con nuestro botón.
  event.preventDefault();
  setInstallPrompt(event as InstallPromptEvent);
});
window.addEventListener('appinstalled', () => {
  setInstallPrompt(null);
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function appendToHead(tag: 'link' | 'meta', attributes: Record<string, string>): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.head.appendChild(element);
  return element;
}

/** Hace instalable la tarjeta, y solo la tarjeta: el resto de la app no lleva manifest. */
export function useCardInstallable(): void {
  useEffect(() => {
    const element = browser.isAppleMobile()
      ? appendToHead('link', { rel: 'apple-touch-icon', href: '/icons/card-apple-180.png' })
      : appendToHead('link', { rel: 'manifest', href: '/card.webmanifest' });
    return () => {
      element.remove();
    };
  }, []);
}

/** El nombre que iOS propone para el ícono (y el título de la página): el del comercio. */
export function useHomeScreenName(name: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = name;
    const meta = appendToHead('meta', { name: 'apple-mobile-web-app-title', content: name });
    return () => {
      document.title = previous;
      meta.remove();
    };
  }, [name]);
}

/** `none`: ya está abierta desde el ícono, o es una computadora sin instalación. */
export type HomeScreenMode = 'prompt' | 'ios-steps' | 'android-steps' | 'none';

export function useHomeScreen(): { mode: HomeScreenMode; installed: boolean; install: () => Promise<void> } {
  const event = useSyncExternalStore(subscribe, () => installPrompt);
  const [installed, setInstalled] = useState(false);

  const install = useCallback(async () => {
    if (event === null) return;
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') setInstalled(true);
    } catch {
      // El navegador ya no deja usar este aviso: quedan los pasos a mano.
    }
    // Cada evento sirve una sola vez.
    setInstallPrompt(null);
  }, [event]);

  let mode: HomeScreenMode = 'none';
  if (!browser.isStandalone()) {
    if (event !== null) mode = 'prompt';
    else if (browser.isAppleMobile()) mode = 'ios-steps';
    else if (browser.isAndroid()) mode = 'android-steps';
  }
  return { mode, installed, install };
}
