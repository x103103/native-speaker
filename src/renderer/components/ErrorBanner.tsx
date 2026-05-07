import React from 'react';

interface Props {
  message: string;
  canRetry: boolean;
  onRetry: () => void;
  onClose: () => void;
}

export function ErrorBanner({ message, canRetry, onRetry, onClose }: Props): JSX.Element {
  return (
    <div className="error">
      <div className="error-msg">{message}</div>
      <div className="error-actions">
        {canRetry && <button onClick={onRetry}>Retry</button>}
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
