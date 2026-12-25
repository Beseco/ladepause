// Läuft vor dem ersten Bild: setzt das zuletzt auf diesem Gerät genutzte Design, damit auch die Anmeldeseite passt und nichts aufblitzt.
// Die Startseite ruft gestalt() danach mit der gemeinsamen Einstellung vom Server auf.
{
  const DESIGNS = ['nachtfahrt', 'polarlicht', 'lounge'], root = document.documentElement, dunkel = matchMedia('(prefers-color-scheme: dark)');
  let design, theme;
  const zeige = () => {
    root.dataset.design = design; root.dataset.theme = theme === 'auto' ? (dunkel.matches ? 'dark' : 'light') : theme;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--leiste').trim();
  };
  window.gestalt = (d, t) => {
    design = DESIGNS.includes(d) ? d : DESIGNS[0]; theme = ['light', 'dark'].includes(t) ? t : 'auto'; zeige();
    try { localStorage.setItem('gestalt', design + ' ' + theme); } catch { /* Speicher gesperrt: geht auch ohne */ }
  };
  dunkel.addEventListener('change', zeige);
  let alt = ''; try { alt = localStorage.getItem('gestalt') || ''; } catch { /* Speicher gesperrt */ }
  window.gestalt(...alt.split(' '));
}
