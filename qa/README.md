# Проверки
- `npm run typecheck && npm run build` — TypeScript и сборка.
- Node 24+: `node qa/gray-box.mjs`, `node qa/second-shift.mjs`, `node qa/alpha.mjs`, `node qa/battle-loss.mjs`, `node qa/save.mjs`.
- `python qa/browser-smoke.py` после сборки: требуется Playwright с Chromium; при необходимости указать `STATION_CHROMIUM`. Открывает production index.html и bundle через локальный статический route; внешняя страница не публикуется.
- Для автоматизированных визуальных проверок можно передать `STATION_FIXTURES=/путь/к/временной/папке` при запуске alpha.mjs. Это настоящие промежуточные состояния программного прохождения (волна, посадка, готовность к выезду), не отдельный «быстрый режим» для игрока и не данные внешних людей.

- `qa/landscape-wave.py`: в эмулированном мобильном Chromium открывает production-сборку с сохранением от `qa/alpha.mjs`, проверяет уместившиеся в 844×390 кнопки обороны и настоящий touch прожектора. Укажите `STATION_FIXTURES` и при необходимости `STATION_CHROMIUM`.
- `qa/offline-smoke.py`: после `npm run offline` открывает HTML прямо с диска (file://), проверяет реальный сбор досок и отсутствие HTTP(S)-запросов.

Дополнительный независимо составленный оптимизированный маршрут без обходов: `node qa/independent-route.mjs`.

- `qa/physical-yard.mjs`: модельные тесты поштучной доставки, частичных заказов и миграции сохранения.
- `qa/fullscreen-smoke.py`: настоящий fullscreen canvas, WASD, пауза, CDP drag на двух ориентациях. `STATION_EVIDENCE` задаёт папку снимков.

- `qa/harvest-loop.mjs` проверяет цену инструментов, сепаратные улучшения, реальные AOE-удары, приём по теплу, сохранение узлов и возобновление ресурсов.

- `qa/expanded-yard.mjs` проверяет центральную геометрию, реальные рецепты, переполненный рюкзак и наземные стопки, сохранение/подбор без дублей и миграцию старого мира.
