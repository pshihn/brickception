# Brickception

A neon brick breaker with six levels and an optional second game inside a paddle window.

## Play locally

Use Node.js 22.13+ or 24+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` for a production build in `dist/` and `npm run preview` to serve it locally.

## Controls

- Launch with Space, a tap, or the Launch Ball button.
- Move with the mouse, touch, left/right arrows or A/D. Hit the edges of the paddle for wider angles.
- Pause with P or Escape. Pick a level with the grid button or the level title.
- Chain hits between returns for up to 5× points. Lightning bricks explode and silver bricks take two hits. Catch falling power-ups to split the ball, widen the paddle or block a miss.
- Clear a level to carry the score forward and regain one life, up to three. Selecting or restarting a level starts a fresh run. The browser stores your best score and sound preference.

## Popup Mode

**The top of the popup is the paddle.** Keep the window over the lower part of the main board. Drag the title bar left, right, up or down to catch the ball. The glowing line marks the outer edge, including the browser frame. Moving or resizing the window changes the actual catch area. The dotted guide shows where a descending ball will cross that height.

- Dragging sideways also steers the small paddle. Clear both boards with three shared lives. Clear the mini board first for multiball.
- A gold-center catch earns 250 points and restores the mini board’s shield. A catch above the pink 2× marks turns the ball pink and doubles its brick points until the next return.
- Catch power-ups on the top edge too. In Popup Mode, the large board gets seven seconds of slow motion (Ⅱ) in place of a wider paddle.
- Use Space to serve, P to pause, arrow keys or WASD to move, and R to recenter. The browser may restrict scripted moves. In that case, use the title bar.
- Allow popups on desktop for the separate window. On phones and when popups are blocked, drag the floating board inside the page. Closing the paddle window returns to single-board play.

## Tests

Run `npm test` for the physics, projection and window geometry tests. With Chrome installed, `npm run test:popup` launches a temporary Vite server and runs headless browser checks. These compare the ball’s rendered position against a separate window’s outer bounds, including moves, height changes and resizing. They also exercise missed catches, keyboard controls and the floating fallback.

## Credits

Developed by [Preet Shihn](https://github.com/pshihn) from an original C++ (Siv3D) concept by [Ryo Suzuki](https://twitter.com/Reputeless).

[BSD 2-Clause License](LICENSE)
