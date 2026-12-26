import { useEffect, useState } from 'preact/hooks';

/** The same as in tokens.css and the parts. A large phone on its side is wide too, but not high. */
const wide = matchMedia('(min-width: 900px) and (min-height: 500px)');

/** A laptop or a desktop. Only for what is another element there: what merely looks different is in the parts' CSS. */
export function useWide(): boolean {
  const [is, setIs] = useState(wide.matches);
  useEffect(() => {
    const look = () => setIs(wide.matches);
    wide.addEventListener('change', look);
    return () => wide.removeEventListener('change', look);
  }, []);
  return is;
}
