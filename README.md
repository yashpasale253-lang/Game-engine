# Y HUB Game Engine — Mobile Preview 0.1

Y HUB is an Android-first, no-code 3D scene editor prototype. It is designed for touch screens and runs as a Progressive Web App (PWA) in a modern mobile browser. It is a playable editor prototype, not yet a full replacement for Unity. See `PRODUCT_PLAN.md` for the product workflow, architecture, version scope and roadmap.

## What is included

- Mobile-first dark editor UI with touch-friendly controls.
- Three.js 3D viewport with orbit, pinch zoom, grid, focus and fullscreen.
- Scene hierarchy and selection from either the hierarchy or 3D viewport.
- Create Cube, Sphere, Plane, Cylinder, Cone, Torus, Point Light and Camera.
- Move / Rotate / Scale gizmo and numeric transform inspector.
- Material color and roughness controls for primitive meshes.
- Import GLB, glTF, OBJ and STL 3D models. GLB is recommended because it packages model data and textures together.
- Import image, audio and video files into a local asset library.
- Basic no-code behaviour blocks: rotate, move up/down and pulse when Play starts.
- Play mode, local autosave with IndexedDB, and portable `.yhub` JSON export/import that embeds imported files.
- PWA manifest so the app can be added to an Android home screen.

## Run on Android

1. Put this folder on a static web host that serves HTTPS (or run it locally on a computer on the same Wi-Fi).
2. Open the hosted `index.html` in Chrome on Android.
3. Use the browser menu and choose **Add to Home screen** / **Install app** when available.
4. Rotate to landscape for more room while editing. The interface also adapts to portrait.

For local testing on a computer, open a terminal in this folder and run:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` on that computer. For an Android phone on the same Wi-Fi, use the computer's local network IP with port `8000`.

## Important prototype notes

- The 3D engine modules are loaded from jsDelivr (Three.js 0.180.0), so an internet connection is needed when the editor loads. The app shell itself is static.
- GLB is the most reliable model import format. A `.gltf` file that references external texture/buffer files may need those dependencies packed into a GLB first.
- Imported files and the active project are stored in the browser's IndexedDB on that device. Use **Project menu → Export project** to make a portable backup.
- Project export is a JSON-based `.yhub` file and includes asset blobs as data URLs; very large projects may create large files.
- This version does not yet contain a native Android APK, a physics engine, animation timeline, multiplayer, terrain editor, collision/event graph, code compiler, or mobile game export pipeline.

## Product roadmap

### 0.2 — Core scene tools
- Save/load multiple named projects and folders.
- Duplicate, group, parent and lock objects.
- Better material editor, texture assignment and environment lighting.
- GLTF animation playback and model thumbnails.

### 0.3 — No-code gameplay
- Event graph with collision, touch input, timers, variables, score, sound and UI blocks.
- Physics bodies, colliders and visual collision settings.
- Prefabs / reusable object groups.

### 0.4 — Build and publish
- Scene management, game settings and mobile input presets.
- Android build/export service and test packaging.
- Performance profiler and device quality presets.

## Project structure

- `index.html` — editor interface and dialogs.
- `styles.css` — responsive mobile/desktop design.
- `app.js` — scene editor, asset import, local storage and behaviour runner.
- `manifest.webmanifest` — PWA metadata.
- `icon.svg` — app icon.

## Browser storage and offline behaviour

The service worker caches the local editor shell after the first successful load. Three.js and its editor controls are loaded from jsDelivr at runtime, so the first load and later 3D sessions still require internet access unless those library files are separately vendored and cached.
