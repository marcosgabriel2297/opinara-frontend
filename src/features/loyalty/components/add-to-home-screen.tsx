import { CopyIcon, SmartphoneIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { browser } from '@/lib/browser';

import { useHomeScreen } from '../home-screen';

/**
 * "Agregar a la pantalla de inicio". Donde el navegador lo permite (Android), abre su diálogo; en
 * iPhone, o si el navegador no lo ofrece, despliega los pasos para hacerlo a mano.
 */
export function AddToHomeScreen() {
  const { mode, installed, install } = useHomeScreen();
  const [showSteps, setShowSteps] = useState(false);
  const stepsId = useId();
  const c = t.loyalty.card.homeScreen;

  if (installed) {
    return (
      <p role="status" className="text-center text-sm">
        {c.installed}
      </p>
    );
  }
  if (mode === 'none') return null;

  const manual = mode !== 'prompt';
  const appleBrowser = browser.appleBrowser();
  const iosSteps = appleBrowser === 'chrome' ? c.iosChromeSteps : c.iosSteps;
  const steps = mode === 'ios-steps' ? iosSteps : c.androidSteps;

  return (
    <div className="grid gap-2">
      <Button
        type="button"
        size="touch"
        variant="outline"
        {...(manual ? { 'aria-expanded': showSteps, 'aria-controls': stepsId } : {})}
        onClick={() => {
          if (manual) setShowSteps((shown) => !shown);
          else void install();
        }}
      >
        <SmartphoneIcon aria-hidden />
        {c.action}
      </Button>
      {manual && (
        <div id={stepsId} hidden={!showSteps} className="bg-card rounded-lg border px-4 py-3 text-sm">
          <ol className="grid list-decimal gap-1.5 pl-5">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {mode === 'android-steps' && <p className="text-muted-foreground mt-2 text-xs">{c.androidHelp}</p>}
          {mode === 'ios-steps' && appleBrowser !== 'safari' && <CopyForSafari />}
        </div>
      )}
    </div>
  );
}

/**
 * La salida para quien se traba en Chrome u otro navegador de iPhone: llevar el link a Safari. Se
 * copia en vez de abrirlo porque iOS no tiene una forma documentada de abrir Safari desde otra app.
 */
function CopyForSafari() {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const c = t.loyalty.card.homeScreen;

  const copy = async () => {
    try {
      // La URL de esta página lleva el token: es la tarjeta.
      await navigator.clipboard.writeText(window.location.href);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };

  return (
    <div className="mt-3 grid gap-2 border-t pt-3">
      <p className="text-muted-foreground text-xs">{c.iosHelp}</p>
      <Button type="button" variant="outline" onClick={() => void copy()}>
        <CopyIcon aria-hidden />
        {c.copyLink}
      </Button>
      <p aria-live="polite" className="text-xs">
        {result === 'copied' ? c.copied : result === 'failed' ? c.copyFailed : null}
      </p>
    </div>
  );
}
