const keyboardMinimum = 120;
const touchKeyboardQuery = '(hover: none) and (pointer: coarse)';

export function touchKeyboard() {
  return typeof window !== 'undefined' && window.matchMedia?.(touchKeyboardQuery).matches === true;
}

export function subscribeTouchKeyboard(change: () => void) {
  const query = typeof window === 'undefined' ? undefined : window.matchMedia?.(touchKeyboardQuery);
  query?.addEventListener('change', change);
  return () => query?.removeEventListener('change', change);
}

export function fitKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  const update = () => {
    const covered = Math.round(root.clientHeight - view.height * view.scale);
    const open = covered > keyboardMinimum;
    root.toggleAttribute('data-keyboard', open);
    if (open) root.style.setProperty('--keyboard-height', `${covered}px`);
    else root.style.removeProperty('--keyboard-height');
    if (open && window.scrollY && document.querySelector('.app-shell, .ob')) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  window.addEventListener('scroll', update);
}
