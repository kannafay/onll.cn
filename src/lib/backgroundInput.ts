// Background canvases sit behind the app and receive clicks via window.
// A native click covers primary mouse, pen and taps without firing on scroll.
export function isBackgroundClick(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0 || event.detail === 0)
    return false
  return !(
    event.target instanceof Element &&
    event.target.closest(
      'a,button,input,textarea,select,label,[contenteditable="true"],[role="button"],[role="dialog"],[role="menu"],[role="listbox"],[data-slot="morph-surface-root"]'
    )
  )
}
