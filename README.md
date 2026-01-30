# Tetris GPT (Vanilla HTML/CSS/JS)

## PyCharm Project Setup Checklist

1. **Folder name**: `tetrisGPT`
2. **Create files** in the project root:
   - `index.html`
   - `style.css`
   - `app.js`
   - `README.md`
3. **Paste the code** from this response into the matching files.
4. **Run a local server** from the project root:
   ```bash
   python -m http.server 8000
   ```
5. **Open the game** in your browser:
   - http://localhost:8000

### Troubleshooting

- **If you see “Not Found”**: make sure you started the server **inside the `tetrisGPT` folder** (the one that contains `index.html`). Then reopen `http://localhost:8000`.
- **If buttons don’t respond**: confirm `app.js` is in the same folder as `index.html` and refresh the page.

## Controls

**Desktop**
- Move: Left / Right
- Soft drop: Down
- Rotate: Up
- Hard drop: Space
- Pause/Resume: P or ESC

**Mobile**
- Swipe left/right: move
- Swipe down: soft drop
- Swipe up: rotate
- Tap: hard drop

## Deployment

This project is static and can be deployed directly to GitHub Pages or Netlify. Just upload the folder contents.
