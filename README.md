# AR-шахматы

Один файл `index.html`: 3D-доска (three.js), правила (chess.js), подсказки ходов,
совет движка, бот, игра по сети по коду комнаты (PeerJS/WebRTC) и AR на столе (WebXR).

## Запустить локально

AR и сеть требуют HTTPS, поэтому локально проверяется только 3D-режим:

```
cd ar-chess
npx serve .
```

Откройте http://localhost:3000 в браузере.

## Выложить на GitHub Pages

1. Создайте публичный репозиторий `ar-chess` на GitHub.
2. Загрузите в него `index.html` (Add file → Upload files).
3. Settings → Pages → Branch: `main`, папка `/ (root)` → Save.
4. Через минуту сайт откроется по адресу `https://<логин>.github.io/ar-chess/`.

## Где работает AR

- Chrome на Android с ARCore (Google Play Services for AR) — да.
- Safari на iPhone — нет (WebXR AR не поддерживается), будет 3D-режим.
