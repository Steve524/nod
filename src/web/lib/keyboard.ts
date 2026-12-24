const keyboardMinimum = 120;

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
    if (open && window.scrollY && document.querySelector('.app-shell')) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  window.addEventListener('scroll', update);
}
