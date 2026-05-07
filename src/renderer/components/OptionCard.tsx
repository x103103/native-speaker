import React from 'react';

interface Props {
  index: number;
  text: string;
  onPick: (text: string) => void;
}

export function OptionCard({ index, text, onPick }: Props): JSX.Element {
  return (
    <button className="option" onClick={() => onPick(text)}>
      <span className="option-num">{index + 1}</span>
      <span className="option-text">{text}</span>
    </button>
  );
}
