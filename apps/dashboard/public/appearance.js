// Runs in the head, before anything is drawn, so that a page that is loaded shows the brightness of
// this screen from its first frame. src/shell/appearance.ts writes the entry and does the same later.
// A file and no module: the content policy allows nothing inline, and a module would come too late.
(() => {
  try {
    const kept = JSON.parse(localStorage.getItem('m-control.appearance'));
    if (kept?.brightness === 'dark' || kept?.brightness === 'light')
      document.documentElement.dataset.mode = kept.brightness;
  } catch {
    // A storage that is turned off, or an entry that is not ours: the page follows the system.
  }
})();
