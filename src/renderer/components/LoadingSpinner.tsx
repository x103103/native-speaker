import React from 'react';

export function LoadingSpinner(): JSX.Element {
  return (
    <div className="centered">
      <div className="spinner" />
      <div className="muted">Improving…</div>
    </div>
  );
}
