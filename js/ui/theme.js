// Тема оформления: светлая или тёмная. Выбор хранится в localStorage (это настройка пользователя).
// Если выбора ещё не было, берётся тема системы. Начальная тема выставляется ещё в index.html, до отрисовки.
import { loadTheme, saveTheme } from '../storage.js';

// Включает тему на странице и обновляет состояние кнопки
function applyTheme(button, theme) {
  document.documentElement.dataset.theme = theme;
  button.setAttribute('aria-pressed', String(theme === 'dark'));
}

// onSaveError вызывается, если выбор не удалось записать в хранилище
export function initTheme(button, onSaveError) {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  let theme = loadTheme() || (systemDark ? 'dark' : 'light');
  applyTheme(button, theme);

  button.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(button, theme);
    if (!saveTheme(theme)) {
      onSaveError();
    }
  });
}
