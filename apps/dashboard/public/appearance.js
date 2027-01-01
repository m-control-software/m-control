// Runs in the head, before anything is drawn, so that a page that is loaded has the look of this
// screen from its first frame. src/shell/appearance.ts writes the entry and does the same later.
// A file and no module: the content policy allows nothing inline, and a module would come too late.
// So it has the ids of packages/tokens once more, and test/appearance.test.ts compares them.
(() => {
  const known = {
    mode: ['dark', 'light'],
    theme: ['panel', 'signal', 'pine', 'plum', 'harbour', 'contrast'],
    font: ['barlow', 'sofia', 'inter', 'atkinson', 'iosevka', 'system'],
    motion: ['reduced'],
  };
  try {
    const kept = JSON.parse(localStorage.getItem('m-control.appearance')) ?? {};
    const look = { ...kept, mode: kept.brightness };
    for (const [name, values] of Object.entries(known))
      if (values.includes(look[name]))
        document.documentElement.dataset[name] = look[name];
  } catch {
    // A storage that is turned off, or an entry that is not ours: the page looks as it does without one.
  }
})();
