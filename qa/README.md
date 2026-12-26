# Проверки
- `npm run typecheck && npm run build` — TypeScript и сборка.
- Node 24+: `node qa/gray-box.mjs`, `node qa/second-shift.mjs`, `node qa/alpha.mjs`, `node qa/battle-loss.mjs`, `node qa/save.mjs`.
- `python qa/browser-smoke.py` после сборки: требуется Playwright с Chromium; при необходимости указать `STATION_CHROMIUM`. Открывает production index.html и bundle через локальный статический route; внешняя страница не публикуется.
- Для автоматизированных визуальных проверок можно передать `STATION_FIXTURES=/путь/к/временной/папке` при запуске alpha.mjs. Это настоящие промежуточные состояния программного прохождения (волна, посадка, готовность к выезду), не отдельный «быстрый режим» для игрока и не данные внешних людей.
