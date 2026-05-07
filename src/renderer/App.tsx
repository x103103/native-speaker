import React, { useEffect, useState } from 'react';
import type { ModalState } from '../shared/types';
import { LoadingSpinner } from './components/LoadingSpinner';
import { OptionCard } from './components/OptionCard';
import { ErrorBanner } from './components/ErrorBanner';

export function App(): JSX.Element {
  const [state, setState] = useState<ModalState>({ kind: 'loading' });

  useEffect(() => {
    void window.improveText.ready().then(setState);
    return window.improveText.onState(setState);
  }, []);

  if (state.kind === 'loading') return <LoadingSpinner />;
  if (state.kind === 'error') {
    return (
      <ErrorBanner
        message={state.message}
        canRetry={state.canRetry}
        onRetry={() => window.improveText.retry()}
        onClose={() => window.improveText.close()}
      />
    );
  }
  return (
    <div className="results">
      <div className="header">Pick a rewrite — click to copy</div>
      {state.options.map((text, i) => (
        <OptionCard
          key={i}
          index={i}
          text={text}
          onPick={(t) => window.improveText.copy(t)}
        />
      ))}
    </div>
  );
}
