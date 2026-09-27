# Тесты сайта

Пять уровней, от быстрых к медленным. Все браузерные проверки идут против того,
что реально уезжает в прод: статический `out/` за nginx из `Dockerfile`/`nginx.conf`.

| Уровень | Где | Инструмент | Нужно заранее |
|---|---|---|---|
| Контент и юнит | `tests/content`, `tests/unit` | vitest | ничего |
| Готовая сборка `out/` | `tests/integration/build` | vitest + node-html-parser | `npm run test:build` |
| Продовый nginx | `tests/integration/nginx` | vitest (fetch/http) | `npm run test:serve` |
| e2e, формы, клавиатура | `tests/e2e` | Playwright | nginx |
| Доступность | `tests/a11y` | @axe-core/playwright | nginx |
| Скриншоты 375/1440 | `tests/visual` | Playwright `toHaveScreenshot` | nginx + Docker |
| Lighthouse, внешние ссылки | `scripts/test/*.mjs` | lighthouse (npx), fetch | nginx / `out/` |

## Команды

```sh
npm test                      # контент + юнит, секунды, без сборки
npm run test:build            # next build c NEXT_PUBLIC_SITE_URL=https://likanutrition.ru
npm run test:integration:build
npm run test:serve            # продовый образ из Dockerfile → lika-test-nginx на :8090
npm run test:serve:fast       # то же, но out/ монтируется в nginx:alpine (без сборки образа)
npm run test:integration:nginx
npm run test:e2e:docker       # e2e + a11y в образе mcr.microsoft.com/playwright
npm run test:visual           # скриншоты в том же образе
npm run test:visual:update    # перезаписать эталоны (только через Docker!)
npm run test:lighthouse       # не блокирует; -- --desktop, -- --no-fail
npm run test:links            # не блокирует; внешние ссылки из out/
npm run test:serve:down       # остановить контейнер
npm run test:all              # всё подряд, как в CI, с остановкой контейнеров в конце
```

`npm run test:e2e` / `test:a11y` запускают Playwright на хосте. На macOS без скачанного
Chromium: `PW_CHANNEL=chrome npm run test:e2e` (установленный Google Chrome).

Порт и имена: контейнеры `lika-test-nginx`, `lika-test-playwright-*`, сеть `lika-test-net`,
порт `8090` (переопределяется `LIKA_TEST_PORT`, базовый URL тестов — `LIKA_BASE_URL`).

## Что проверяется

**Контент (`tests/content`).** Услуги: id/названия уникальны, цены в формате `3 500 ₽`
и по возрастанию, таблица пакетов совпадает с карточками (название в «ёлочках», цена,
порядок), дорогой пакет включает всё из дешёвого, «Цены от …» в description = минимальная
цена. Отзывы: скриншоты существуют и не повторяются, даты не в будущем. Иконки
`benefits`/`about` объявлены в `iconMap` компонентов. Во всём контенте — нет пустых строк,
плейсхолдеров (TODO, lorem, XXX, `{{…}}`, undefined/NaN), двойных пробелов. Контакты в
`siteConfig` и `socialLinks` совпадают. Картинки в `public/images` — настоящие JPEG/PNG,
не тяжелее 500 КБ и 2560 px.

**Блог.** Frontmatter: только поля `title`, `excerpt`, `date`, `image`, `tags`; `title` ≤ 70,
`excerpt` 50–160 символов (это meta description); `date` — строка `"YYYY-MM-DD"` в кавычках
(без кавычек YAML отдаёт объект Date и ломает сортировку и `<time>`); дата не в будущем —
**отложенной публикации в коде нет**, `getAllPosts` публикует каждый `.md` сразу; slug =
имя файла, латиница kebab-case, уникален без учёта регистра; в теле нет `# h1` (h1 рисует
страница), заголовки не повторяются и не прыгают через уровень; внутренние ссылки ведут на
существующие маршруты со слэшем, картинки — на файлы в `public/`; markdown рендерится.

**Сборка (`tests/integration/build`).** Все страницы и статьи сгенерированы, лишних нет;
у каждой — `lang="ru"`, уникальные title/description, canonical на себя со слэшем, og:*,
одна robots-мета без noindex, один h1; JSON-LD парсится, содержит общий граф layout,
его URL ведут на существующие страницы, BreadcrumbList корректен, Offer с `priceCurrency`,
нет выдуманных рейтингов; все внутренние ссылки и ассеты существуют, ссылки со слэшем,
якоря ведут на существующие id; внешние ссылки https с `rel=noopener`; tel/mailto/Telegram
совпадают с `socialLinks`; услуги, цены и вопросы FAQPage видны в HTML; статьи совпадают с
frontmatter (h1, Article, `<time>`, крошки). Sitemap содержит ровно публичные URL, robots
указывает на sitemap домена сборки.

**nginx.** Коды 200/301/404, скрытые файлы закрыты, заголовки безопасности на HTML и на
статике, кэш (хешированные ассеты — год и immutable, HTML — нет), gzip для HTML/JS/CSS/XML.

**e2e.** Все страницы на 1440 и 375: код 200, без ошибок консоли, без битых запросов и
картинок, без горизонтального скролла, без запросов во внешний интернет. Навигация шапки
и подвала, мобильное меню, CTA, блог, модалки, FAQ, карусель, ссылки на мессенджеры
(href/target/rel, без перехода на внешние сайты), 404, клавиатура (skip-link, порядок Tab,
индикатор фокуса, Escape).

**Формы.** `api.telegram.org` всегда перехвачен `page.route` — реальные заявки не
уходят; вдобавок фикстура обрывает любые запросы не на baseURL. Токен подставляется в
`window.__TELEGRAM_BOT_TOKEN__`. Проверяются: HTML-валидация, JS-валидация, блокировка без
согласия, тело запроса к Bot API, успех и очистка формы, состояние «Отправка...» и защита от
дубля, сетевая ошибка и 400 с сохранением ввода и повтором, отсутствие токена, aria-live,
заполнение только клавиатурой.

**Скриншоты.** 9 страниц (2 статьи) целиком + первый экран, мобильное меню, форма в
состояниях ошибки и успеха, модалка пакетов — на 375 и 1440. Детерминизм: фейковые часы
Playwright на паузе с загрузки и `runFor(3000)` (анимации Framer Motion, автоплей отзывов,
год в подвале), `reducedMotion: 'reduce'`, `animations: 'disabled'`, ожидание шрифтов и
всех картинок. Эталоны — `tests/visual/__screenshots__/<проект>/<имя>-linux.png`.

## Эталоны скриншотов

Снимаются и сравниваются **только** в `mcr.microsoft.com/playwright:v<версия>-noble`, версия
берётся из установленного `@playwright/test`. На macOS тесты `tests/visual` пропускаются,
если запускать их не через Docker. После намеренного изменения вёрстки:

```sh
npm run test:serve            # или test:serve:fast после npm run test:build
npm run test:visual:update
git diff --stat tests/visual  # просмотреть изменённые PNG перед коммитом
```

При обновлении `@playwright/test` эталоны нужно перегенерировать.

## Известные дефекты (it.fails / test.fail)

Реальные баги продукта и контента не «зелёнятся» подгонкой ожиданий: тест пишет правильное
поведение и помечен `it.fails` (vitest) или `test.fail` (Playwright) с причиной. Пока
дефект есть — тест зелёный; когда дефект исправят, тест упадёт с «Expected to fail, but
passed» — пометку и запись в `KNOWN` нужно удалить.

Технические дефекты исправлены 2026-09-27. Открытыми остались только решения владельца:

| Что | Где закреплено |
|---|---|
| Демо-статья шаблона `example-article` в блоге и sitemap (пустой `image`, тонкий текст, свой `# …` в исходнике) | `tests/content/blog.test.ts`, `KNOWN` |
| `public/images/about/nutritionist.jpg` — не картинка, а текстовая заглушка (DOKPLOY_SETUP.md называет её OG-картинкой) | `tests/content/assets.test.ts`, `KNOWN_BROKEN` |
| WhatsApp есть в `socialLinks` и JSON-LD `sameAs`, но ссылки на страницах нет | `tests/e2e/links.spec.ts` |
| Контраст фирменных цветов: белый текст на золотом `accent-400` (2.23:1, все CTA) и номера FAQ `sage-200` (1.59:1) | `tests/a11y/axe.spec.ts`, `KNOWN` |

## CI

`.github/workflows/tests.yml`: `static` (lint, typecheck, контент) → `build` (next build,
проверки `out/`, артефакт `out`) → `docker` (продовый образ, nginx, e2e + a11y + visual в
контейнере Playwright, отчёт `playwright-report` при падении) и `advisory` (Lighthouse
mobile/desktop и внешние ссылки, `continue-on-error`).
