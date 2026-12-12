# Y HUB Game Engine — Product Plan

## 1. Product goal

Build a mobile-first, no-code 3D game creation environment that feels approachable on a phone while retaining the essential workflow of a 3D editor: create a scene, add objects, import assets, change properties, add simple behaviour, test, and save.

**Primary platform:** Android phones and tablets.

**Interaction principle:** large touch targets, short panels, direct manipulation in the viewport, and visual controls instead of a code editor.

## 2. User workflow

1. **Create a project** — name it and open an empty scene.
2. **Build a scene** — add primitive objects, lights and a camera; or import a 3D model.
3. **Arrange objects** — select from the scene list or tap the object in the viewport, then move / rotate / scale it.
4. **Style objects** — edit basic material colour and roughness.
5. **Add behaviour** — attach a simple event/action block to a selected object.
6. **Test** — press Play, observe behaviours, then stop to return to editing.
7. **Save/share** — autosave in browser storage and export a portable project file.

## 3. Navigation and screen design

### Phone / portrait
- Top bar: brand, project name, save state and Play control.
- Tool strip: transform mode, quick primitive tools, focus and grid.
- Main canvas: 3D viewport, camera controls and unobtrusive hints.
- Bottom navigation: Scene, Assets, Inspector and Logic.
- Collapsible bottom sheet: contextual controls without permanently covering the viewport.

### Tablet / desktop browser
- Left panel: scene hierarchy.
- Centre: 3D viewport.
- Right panel: Inspector and Visual Logic tabs.

### Visual direction
- Near-black blue-grey surfaces to protect contrast in a dark editor.
- Teal accent for active editing state and positive actions.
- Neutral type and small technical labels for density without clutter.
- Responsive layout; landscape is recommended for longer editing sessions, but portrait remains supported.

## 4. Version 0.1 scope (implemented in this preview)

| Area | Included now |
|---|---|
| 3D viewport | Three.js renderer, orbit, pinch zoom, grid, axes, focus and fullscreen |
| Scene hierarchy | List, selection and object count |
| Object creation | Cube, sphere, plane, cylinder, cone, torus, point light and camera |
| Transform editor | Move, rotate and scale gizmo, plus numeric position / rotation / scale fields |
| Basic material | Primitive material colour and roughness |
| Model import | GLB, glTF, OBJ and STL; GLB recommended |
| Asset library | Import image, audio and video files for project storage |
| No-code logic | Play-start blocks for rotate, move up/down and pulse |
| Test mode | Play / Stop behaviour runner |
| Project persistence | Local IndexedDB autosave and portable `.yhub` export/import |
| Mobile install | PWA manifest and cached local app shell |

## 5. Technical architecture

- **UI:** semantic HTML and responsive CSS; no framework required for the prototype.
- **3D runtime:** Three.js 0.180.0 with OrbitControls, TransformControls, GLTFLoader, OBJLoader and STLLoader.
- **Asset formats:** browser `File` / `Blob` objects stored in IndexedDB; GLB is the preferred portable model format.
- **Project format:** JSON document with scene object transforms, object types, logic blocks and embedded asset data URLs during export.
- **Persistence:** IndexedDB database `yhub-mobile-engine`, with separate `projects` and `assets` stores.
- **PWA:** manifest plus a service worker for the local editor shell. Three.js modules are loaded from jsDelivr at runtime.

## 6. Important constraints of this preview

- This is an installable web-app preview, not a signed Android APK.
- A full game engine requires additional systems: physics, colliders, animation state, audio playback/mixing, UI canvas, input mapping, prefabs, scenes, build pipeline and runtime packaging.
- `.gltf` files may reference external buffers/textures. GLB is recommended because it packages these resources together. OBJ materials and texture sidecars are not yet bundled automatically.
- The visual logic panel is an intentionally small starter set, not a complete node graph.
- Browser storage is device/browser-specific. Export the `.yhub` file for backups and transfers.
- The CDN-based Three.js modules require internet access when the editor's 3D runtime loads.

## 7. Development roadmap

### Milestone 0.2 — Scene workflow
- Multiple projects and named scenes.
- Duplicate, group, parent, lock, hide and delete objects.
- Better selection outline and multi-selection.
- Drag-and-drop asset placement and thumbnails.
- Materials with texture maps and environment lighting.
- GLTF animation clip preview.

### Milestone 0.3 — No-code gameplay systems
- Node graph with events, conditions, actions and variables.
- Touch input, collision events, timers, score and UI updates.
- Rigid-body physics, colliders and trigger volumes.
- Audio source and spatial audio controls.
- Prefabs and reusable object collections.

### Milestone 0.4 — Game runtime and export
- Scene manager and project/game settings.
- Resolution, orientation, quality and input presets.
- Performance profiler and mobile device presets.
- Native Android runtime wrapper and APK/AAB build pipeline.
- Exported game test/install workflow.

## 8. Acceptance checklist for this preview

- [ ] App shell opens over HTTPS or a local web server.
- [ ] Empty scene appears with a first-project prompt.
- [ ] Primitive buttons create objects in the 3D scene and hierarchy.
- [ ] Selecting an object exposes its transform controls and properties.
- [ ] A `.glb` model can be imported from the device file picker.
- [ ] Image/audio/video assets appear in the asset library.
- [ ] A visual behaviour can be added and observed in Play mode.
- [ ] Project changes persist after reloading the same browser profile.
- [ ] Exported `.yhub` can be opened in another browser profile/device with its included assets.

## 9. Recommended next build target

The highest-value next milestone is **0.2 scene workflow**, especially multi-project management, duplicate/group/parent actions, texture assignment and GLTF animation preview. These capabilities strengthen the editor before adding a larger gameplay node system or native APK packaging.
