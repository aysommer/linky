export function applySystemTheme() {
  const preference = window.matchMedia('(prefers-color-scheme: dark)');

  function updateTheme() {
    document.documentElement.classList.toggle('dark', preference.matches);
    document.documentElement.classList.toggle('light', !preference.matches);
  }

  updateTheme();
  preference.addEventListener('change', updateTheme);
  return () => preference.removeEventListener('change', updateTheme);
}
