// ---------- theme and work surface ----------
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const dark = PREFS.theme === 'dark' || (PREFS.theme === 'system' && mq && mq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.surface = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--work-color', dark ? PREFS.surfaceDark : PREFS.surfaceLight);
  paint3D();
}
if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (PREFS.theme === 'system') applyTheme(); });
function toggleTheme() { PREFS.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); flash(PREFS.theme === 'dark' ? 'Dark theme' : 'Light theme'); }
function surfaceColors() {
  dialog('Preview background colors', [['light','Light mode',PREFS.surfaceLight,'color'],['dark','Dark mode',PREFS.surfaceDark,'color']], v => {
    PREFS.surfaceLight=v.light; PREFS.surfaceDark=v.dark; savePrefs(); applyTheme(); draw2D();
  });
}
