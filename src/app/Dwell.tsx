import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from 'react';

/** Dwell time in ms for every DwellButton below; 0 means dwell is off and buttons need a click. */
export const DwellContext = createContext(0);

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { onActivate: () => void };

/**
 * A button that also activates when the pointer rests on it for the dwell time, for eye trackers and
 * head pointers that move the mouse. It fires once per visit: look away and back to fire again.
 * Touch is left to the normal click, so a tap never fires twice.
 */
export function DwellButton({ onActivate, className = '', disabled, style, ...rest }: Props) {
  const dwellMs = useContext(DwellContext);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dwelling, setDwelling] = useState(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setDwelling(false);
  };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled]);

  const onPointerEnter = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dwellMs || disabled || e.pointerType === 'touch') return;
    cancel();
    setDwelling(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setDwelling(false);
      onActivate();
    }, dwellMs);
  };

  return (
    <button
      {...rest}
      disabled={disabled}
      className={`${className}${dwelling ? ' dwelling' : ''}`}
      style={{ ...style, ['--dwell-ms' as string]: `${dwellMs}ms` }}
      onClick={() => {
        cancel();
        onActivate();
      }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={cancel}
    />
  );
}
