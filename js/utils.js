// Вспомогательные функции: задержка ввода, очистка HTML, проверка ссылок и форматирование.

// Откладывает вызов, пока пользователь не перестанет вводить текст на delay миллисекунд.
// Метод cancel отменяет вызов, который ещё ждёт своей очереди
export function debounce(fn, delay) {
  let timerId = null;

  function debounced(...args) {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  }

  debounced.cancel = () => clearTimeout(timerId);
  return debounced;
}

// Описание сериала приходит из API с HTML-тегами. DOMParser разбирает его в «мёртвый» документ:
// скрипты там не выполняются, картинки не грузятся. Оттуда берём только текст через textContent
export function htmlToText(html) {
  if (typeof html !== 'string' || html === '') {
    return '';
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style').forEach((node) => node.remove()); // их текст в описании не нужен

  // после абзацев и переносов ставим перевод строки, иначе соседние абзацы слипнутся
  doc.body.querySelectorAll('br').forEach((node) => node.after('\n'));
  doc.body.querySelectorAll('p').forEach((node) => node.after('\n\n'));

  return doc.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
}

// Ссылка из API подходит, только если это http или https: адреса со скриптами и данными отбрасываются
export function isSafeUrl(value) {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (error) {
    return false;
  }
}

// Безопасная ссылка или пустая строка
export function safeUrl(value) {
  return isSafeUrl(value) ? value : '';
}

// Длина в символах Unicode: эмодзи считается за один символ, а не за два
export function countChars(value) {
  return Array.from(value).length;
}

// 6.4 -> "6,4"; нет оценки -> "нет"
export function formatRating(value) {
  return typeof value === 'number' ? value.toFixed(1).replace('.', ',') : 'нет';
}

// "2012-04-15" -> "15.04.2012". Пустая или странная дата дают пустую строку
export function formatAirdate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
}

// "2012-04-15" -> "2012"
export function getYear(value) {
  return typeof value === 'string' ? value.slice(0, 4) : '';
}

// Время добавления в список: 1733576709000 -> "7 декабря 2024"
export function formatAddedDate(timestamp) {
  return new Date(timestamp).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Склонение: pluralize(2, ['эпизод', 'эпизода', 'эпизодов']) -> "эпизода"
export function pluralize(count, forms) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) {
    return forms[2];
  }
  if (last === 1) {
    return forms[0];
  }
  if (last >= 2 && last <= 4) {
    return forms[1];
  }
  return forms[2];
}
