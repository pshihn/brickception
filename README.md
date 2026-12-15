# Brickception

A neon brick breaker with six levels and an optional second game inside a paddle window.

## Play locally

Use Node.js 22.13+ or 24+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the physics tests, `npm run build` for a production build in `dist/`, and `npm run preview` to serve it locally.

## Controls

- Launch with Space, a tap, or the Launch Ball button.
- Move with the mouse, touch, left/right arrows or A/D. Hit the edges of the paddle for wider angles.
- Pause with P or Escape. Pick a level with the grid button or the level title.
- Chain hits between returns for up to 5× points. Lightning bricks explode and silver bricks take two hits. Catch falling power-ups to split the ball, widen the paddle or block a miss.
- Clear a level to carry the score forward and regain one life, up to three. Selecting or restarting a level starts a fresh run. The browser stores your best score and sound preference.

## Popup Mode

On desktop, allow popups and keep both windows visible. Drag the popup by its title bar to steer both paddles, or use the normal controls in either window. The two boards share lives. The popup starts each serve with a shield. Clear it first to send extra balls to the main board. Closing the popup returns to single-board play.

## Credits

Developed by [Preet Shihn](https://github.com/pshihn) from an original C++ (Siv3D) concept by [Ryo Suzuki](https://twitter.com/Reputeless).

[BSD 2-Clause License](LICENSE)
