import type { MouseEvent } from 'react';
import { DwellButton } from './Dwell';
import { KEY_ROWS, type ScreenKey } from './keys';

type Props = {
  /** Whether the next letter goes into a spelled word, to label the space key. */
  spelling: boolean;
  hasText: boolean;
  onKey: (key: ScreenKey) => void;
};

/** Large on-screen keys for mouse, touch, switch or eye-gaze users. Keeps focus in the typing box. */
export function Keyboard({ spelling, hasText, onKey }: Props) {
  const keep = (e: MouseEvent) => e.preventDefault();
  return (
    <div className="keyboard" role="group" aria-label="On-screen keyboard">
      {KEY_ROWS.map((row, r) => (
        <div key={r} className="krow">
          {row.map((char) => (
            <DwellButton
              key={char}
              className="key"
              onMouseDown={keep}
              onActivate={() => onKey({ kind: 'char', char })}
              aria-label={char === "'" ? 'apostrophe' : char}
            >
              {char}
            </DwellButton>
          ))}
        </div>
      ))}
      <div className="krow">
        <DwellButton className="key wide" onMouseDown={keep} onActivate={() => onKey({ kind: 'space' })}>
          Space <small>{spelling ? 'back to initials' : 'spell a word'}</small>
        </DwellButton>
        <DwellButton className="key" onMouseDown={keep} disabled={!hasText} onActivate={() => onKey({ kind: 'back' })} aria-label="Delete last letter">
          ⌫
        </DwellButton>
        <DwellButton className="key" onMouseDown={keep} disabled={!hasText} onActivate={() => onKey({ kind: 'clear' })}>
          Clear
        </DwellButton>
      </div>
    </div>
  );
}
