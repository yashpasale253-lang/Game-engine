import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/STLLoader.js';

const $ = (id) => document.getElementById(id);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.warn('Y HUB offline shell registration skipped:', err)));
}
const toastRegion = $('toastRegion');
const state = {
  projectName: 'My First Game', selected: null, objects: [], assets: [],
  activeMobilePanel: 'scene', sheetOpen: false, playMode: false, showGrid: true,
  logic: new Map(), undo: [], redo: [], saveTimer: null, animationFrame: 0,
  playStartedAt: 0, lastFrame: 0, fileObjectUrls: [],
};

function toast(message, kind = '') {
  const node = document.createElement('div'); node.className = `toast ${kind}`; node.textContent = message; toastRegion.appendChild(node);
  setTimeout(() => node.remove(), 2600);
}
function safeName(name) { return (name || 'Untitled').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60); }
function newId() { return `yh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }

// IndexedDB keeps the working project and imported files on this device.
const DB_NAME = 'yhub-mobile-engine';
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
async function dbPut(storeName, value) {
  const db = await openDB(); return new Promise((resolve, reject) => { const tx = db.transaction(storeName, 'readwrite'); tx.objectStore(storeName).put(value); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
}
async function dbGet(storeName, key) {
  const db = await openDB(); return new Promise((resolve, reject) => { const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}
async function dbGetAll(storeName) {
  const db = await openDB(); return new Promise((resolve, reject) => { const req = db.transaction(storeName, 'readonly').objectStore(storeName).getAll(); req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error); });
}
async function dbClear(storeName) {
  const db = await openDB(); return new Promise((resolve, reject) => { const tx = db.transaction(storeName, 'readwrite'); tx.objectStore(storeName).clear(); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
}

// Three.js scene setup.
const viewport = $('viewport');
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c1420);
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1500); camera.position.set(7, 5.5, 8);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8)); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
viewport.appendChild(renderer.domElement);
const orbit = new OrbitControls(camera, renderer.domElement); orbit.enableDamping = true; orbit.dampingFactor = .075; orbit.target.set(0, .6, 0); orbit.minDistance = 1.2; orbit.maxDistance = 100;
const transform = new TransformControls(camera, renderer.domElement); scene.add(transform.getHelper());
transform.addEventListener('dragging-changed', e => { orbit.enabled = !e.value; if (!e.value) { recordHistory(); markDirty(); } });
transform.addEventListener('objectChange', () => renderAllProperties());
const hemi = new THREE.HemisphereLight(0xc7e7ff, 0x293342, 1.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(5, 9, 5); scene.add(sun);
sun.castShadow = false;
const grid = new THREE.GridHelper(100, 100, 0x456171, 0x29394a); grid.position.y = -0.012; scene.add(grid);
const axes = new THREE.AxesHelper(1.5); axes.position.set(0, .02, 0); scene.add(axes);
const gltfLoader = new GLTFLoader(); const objLoader = new OBJLoader(); const stlLoader = new STLLoader();
let lastWidth = 0, lastHeight = 0;
function resizeRenderer() {
  const rect = viewport.getBoundingClientRect(); const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
  if (w !== lastWidth || h !== lastHeight) { lastWidth = w; lastHeight = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
function animate(now = 0) {
  state.animationFrame = requestAnimationFrame(animate); resizeRenderer(); orbit.update();
  if (state.playMode) runLogic(now);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
window.addEventListener('resize', resizeRenderer);

function makeMaterial(color = '#4cc9b0') { return new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: .08 }); }
function makeShape(type) {
  let geometry;
  if (type === 'cube') geometry = new THREE.BoxGeometry(1, 1, 1);
  else if (type === 'sphere') geometry = new THREE.SphereGeometry(.62, 32, 20);
  else if (type === 'plane') geometry = new THREE.PlaneGeometry(2, 2);
  else if (type === 'cylinder') geometry = new THREE.CylinderGeometry(.55, .55, 1.2, 32);
  else if (type === 'cone') geometry = new THREE.ConeGeometry(.62, 1.3, 32);
  else if (type === 'torus') geometry = new THREE.TorusGeometry(.55, .18, 14, 48);
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, makeMaterial()); mesh.castShadow = true; mesh.receiveShadow = true;
  if (type === 'plane') { mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0; mesh.material.side = THREE.DoubleSide; }
  else mesh.position.y = type === 'torus' ? 1 : .65;
  mesh.userData.yhub = { type, id: newId(), logic: [] }; mesh.name = `${type[0].toUpperCase()}${type.slice(1)}`;
  return mesh;
}
function addObject(type) {
  if (state.playMode) return toast('Stop Play Mode before editing.', 'warn');
  let object;
  if (['cube','sphere','plane','cylinder','cone','torus'].includes(type)) object = makeShape(type);
  else if (type === 'pointLight') { object = new THREE.PointLight(0xffffff, 7, 15); object.position.set(1, 2, 1); object.userData.yhub = { type, id: newId(), logic: [] }; object.name = 'Point Light'; }
  else if (type === 'camera') { object = new THREE.PerspectiveCamera(50, 1, .1, 500); object.position.set(3, 2, 4); object.userData.yhub = { type, id: newId(), logic: [] }; object.name = 'Camera'; }
  if (!object) return;
  object.userData.editorObject = true; scene.add(object); state.objects.push(object); selectObject(object); recordHistory(); markDirty(); toast(`${object.name} added to scene.`);
}
function addModelToScene(model, asset) {
  model.userData.yhub = { type: 'model', id: newId(), assetId: asset.id, logic: [] }; model.userData.editorObject = true;
  if (!model.name || model.name === 'Scene') model.name = asset.name.replace(/\.[^.]+$/, '');
  // Frame model height to a practical editor size without changing proportions.
  const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
  const maxSide = Math.max(size.x, size.y, size.z);
  if (maxSide > 0) { const scale = 2 / maxSide; model.scale.multiplyScalar(scale); }
  const framed = new THREE.Box3().setFromObject(model); model.position.y -= framed.min.y;
  scene.add(model); state.objects.push(model); selectObject(model); recordHistory(); markDirty();
}
function selectObject(object) {
  state.selected = object || null;
  if (object && !state.playMode) transform.attach(object); else transform.detach();
  renderAllPanels();
}
function removeObject(object) {
  if (!object) return; transform.detach(); scene.remove(object);
  object.traverse?.(child => { if (child.geometry && child.geometry.dispose) child.geometry.dispose(); if (child.material) { const mats = Array.isArray(child.material) ? child.material : [child.material]; mats.forEach(m => m.dispose?.()); } });
  state.objects = state.objects.filter(item => item !== object); state.logic.delete(object.userData.yhub?.id);
  selectObject(state.objects.at(-1) || null); recordHistory(); markDirty();
}
function setTransformMode(mode) {
  transform.setMode(mode); document.querySelectorAll('[data-transform]').forEach(btn => btn.classList.toggle('active', btn.dataset.transform === mode));
}
function focusSelected() {
  if (!state.selected) return toast('Select an object first.', 'warn');
  const box = new THREE.Box3().setFromObject(state.selected); const center = box.getCenter(new THREE.Vector3()); const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 1); const direction = camera.position.clone().sub(orbit.target).normalize();
  orbit.target.copy(center); camera.position.copy(center.clone().add(direction.multiplyScalar(radius * 2.4 + 2))); camera.near = Math.max(.01, radius / 100); camera.updateProjectionMatrix(); orbit.update();
}
function resetCamera() { camera.position.set(7, 5.5, 8); orbit.target.set(0, .6, 0); orbit.update(); }

function renderHierarchy(target) {
  target.innerHTML = '';
  if (!state.objects.length) { const empty = document.createElement('div'); empty.className = 'panel-empty-row'; empty.textContent = 'No objects yet. Add a cube or import a model.'; target.appendChild(empty); }
  state.objects.forEach(object => {
    const row = document.createElement('button'); row.className = `tree-item ${object === state.selected ? 'selected' : ''}`;
    const icon = object.userData.yhub?.type === 'model' ? '⬡' : object.userData.yhub?.type === 'pointLight' ? '✦' : object.userData.yhub?.type === 'camera' ? '◉' : '◧';
    row.innerHTML = `<span class="tree-object-icon">${icon}</span><span class="tree-name"></span><span class="tree-type"></span>`;
    row.querySelector('.tree-name').textContent = object.name; row.querySelector('.tree-type').textContent = object.userData.yhub?.type === 'model' ? 'MODEL' : (object.userData.yhub?.type || 'OBJECT').toUpperCase();
    row.addEventListener('click', () => { selectObject(object); if (window.matchMedia('(max-width: 820px)').matches) setMobilePanel('inspector', true); }); target.appendChild(row);
  });
  $('objectCount').textContent = state.objects.length;
  $('emptyWelcome').style.display = state.objects.length ? 'none' : 'block';
}
function makeInspectorMarkup() {
  const object = state.selected;
  if (!object) return `<div class="empty-inspector"><b>Nothing selected</b>Choose an object in the hierarchy or tap it in the 3D view to edit its properties.</div>`;
  const pos = object.position, rot = object.rotation, scale = object.scale;
  const deg = n => THREE.MathUtils.radToDeg(n);
  const type = object.userData.yhub?.type || 'object';
  const color = object.material?.color ? `#${object.material.color.getHexString()}` : '#ffffff';
  const visible = object.visible;
  return `<div class="object-title"><div class="object-avatar">${type === 'model' ? '⬡' : '◧'}</div><input id="objectNameInput" aria-label="Object name" value="${escapeHtml(object.name)}" maxlength="48"></div>
    <div class="section-label">TRANSFORM <small>WORLD SPACE</small></div>
    <div class="section-label"><span>Position</span></div><div class="property-grid"><span class="axis-label x">X</span><input data-prop="position" data-axis="x" type="number" step="0.1" value="${fmt(pos.x)}"><input data-prop="position" data-axis="y" type="number" step="0.1" value="${fmt(pos.y)}"><input data-prop="position" data-axis="z" type="number" step="0.1" value="${fmt(pos.z)}"></div>
    <div class="section-label"><span>Rotation</span><small>DEGREES</small></div><div class="property-grid"><span class="axis-label x">X</span><input data-prop="rotation" data-axis="x" type="number" step="5" value="${fmt(deg(rot.x))}"><input data-prop="rotation" data-axis="y" type="number" step="5" value="${fmt(deg(rot.y))}"><input data-prop="rotation" data-axis="z" type="number" step="5" value="${fmt(deg(rot.z))}"></div>
    <div class="section-label"><span>Scale</span><small>UNIFORM OR PER AXIS</small></div><div class="property-grid"><span class="axis-label x">X</span><input data-prop="scale" data-axis="x" type="number" min="0.01" step="0.1" value="${fmt(scale.x)}"><input data-prop="scale" data-axis="y" type="number" min="0.01" step="0.1" value="${fmt(scale.y)}"><input data-prop="scale" data-axis="z" type="number" min="0.01" step="0.1" value="${fmt(scale.z)}"></div>
    ${object.material?.color ? `<div class="section-label">APPEARANCE</div><div class="field-row color-row"><label>Base color</label><input type="color" id="objectColorInput" value="${color}"><span>Material tint</span></div><div class="field-row"><label>Roughness</label><input class="field-input" type="number" id="roughnessInput" min="0" max="1" step="0.05" value="${fmt(object.material.roughness ?? .6)}"></div>` : ''}
    <div class="section-label">OBJECT</div><label class="toggle-row">Visible in scene <input class="switch" type="checkbox" id="objectVisibleInput" ${visible ? 'checked' : ''}></label>
    <button class="delete-object" id="deleteObjectBtn">⌫ &nbsp; Delete object</button>`;
}
function renderInspector(target) {
  target.innerHTML = makeInspectorMarkup();
  if (!state.selected) return;
  const object = state.selected;
  const nameInput = target.querySelector('#objectNameInput');
  nameInput?.addEventListener('change', () => { object.name = nameInput.value.trim() || 'Object'; markDirty(); renderAllPanels(); });
  target.querySelectorAll('[data-prop]').forEach(input => input.addEventListener('change', () => {
    const { prop, axis } = input.dataset; let value = Number(input.value); if (!Number.isFinite(value)) return;
    if (prop === 'rotation') value = THREE.MathUtils.degToRad(value);
    if (prop === 'scale') value = Math.max(.01, value);
    object[prop][axis] = value; transform.updateMatrixWorld(); renderAllPanels(); recordHistory(); markDirty();
  }));
  target.querySelector('#objectColorInput')?.addEventListener('input', e => { if (object.material?.color) { object.material.color.set(e.target.value); markDirty(); } });
  target.querySelector('#roughnessInput')?.addEventListener('change', e => { if (object.material) { object.material.roughness = THREE.MathUtils.clamp(Number(e.target.value), 0, 1); markDirty(); } });
  target.querySelector('#objectVisibleInput')?.addEventListener('change', e => { object.visible = e.target.checked; markDirty(); });
  target.querySelector('#deleteObjectBtn')?.addEventListener('click', () => removeObject(object));
}
function fmt(v) { return Number(v).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1'); }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function renderAssets(target) {
  const query = (target.querySelector('.asset-search')?.value || '').toLowerCase();
  target.innerHTML = `<div class="asset-toolbar"><input class="asset-search" placeholder="Search assets…" aria-label="Search assets" value="${escapeHtml(query)}"><button class="asset-import" type="button">＋ Import</button></div><div class="asset-grid"></div>`;
  const search = target.querySelector('.asset-search');
  search.addEventListener('input', () => {
    const q = search.value.toLowerCase();
    target.querySelectorAll('.asset-card').forEach(card => { card.hidden = !card.dataset.assetName.includes(q); });
    const empty = target.querySelector('.asset-empty');
    const visible = Array.from(target.querySelectorAll('.asset-card')).some(card => !card.hidden);
    if (empty) empty.hidden = visible;
  });
  target.querySelector('.asset-import').addEventListener('click', importAssets);
  const gridEl = target.querySelector('.asset-grid'); const assets = state.assets.filter(a => a.name.toLowerCase().includes(query));
  if (!assets.length) { gridEl.innerHTML = `<div class="asset-empty">No assets imported yet.<br>Bring in a GLB model, texture, sound or video.</div>`; return; }
  assets.forEach(asset => {
    const card = document.createElement('button'); card.className = 'asset-card'; card.dataset.assetName = asset.name.toLowerCase();
    const preview = document.createElement('div'); preview.className = 'asset-preview';
    if (asset.kind === 'image' && asset.blob) { const img = document.createElement('img'); img.src = URL.createObjectURL(asset.blob); img.onload = () => URL.revokeObjectURL(img.src); preview.appendChild(img); }
    else preview.textContent = asset.kind === 'model' ? '⬡' : asset.kind === 'audio' ? '♫' : asset.kind === 'video' ? '▷' : '▤';
    const name = document.createElement('b'); name.textContent = asset.name;
    const meta = document.createElement('small'); meta.textContent = `${asset.kind.toUpperCase()} · ${formatBytes(asset.size)}`;
    card.append(preview, name, meta); card.addEventListener('click', () => asset.kind === 'model' ? useModelAsset(asset) : toast(`${asset.name} is in your asset library.`)); gridEl.appendChild(card);
  });
}
function formatBytes(bytes = 0) { if (bytes < 1024) return `${bytes} B`; if (bytes < 1048576) return `${(bytes/1024).toFixed(1)} KB`; return `${(bytes/1048576).toFixed(1)} MB`; }

function getLogic(object) { const id = object?.userData.yhub?.id; if (!id) return []; if (!state.logic.has(id)) state.logic.set(id, object.userData.yhub.logic || []); return state.logic.get(id); }
function renderLogic(target) {
  const object = state.selected;
  if (!object) { target.innerHTML = `<div class="empty-inspector"><b>Select an object</b>Choose a scene object to give it simple no-code behaviours.</div>`; return; }
  const logic = getLogic(object);
  target.innerHTML = `<div class="object-title"><div class="object-avatar">◇</div><div><b style="font-size:11px">${escapeHtml(object.name)}</b><div style="font-size:9px;color:#78889e;margin-top:3px">Visual behaviour blocks</div></div></div><p class="logic-intro">Connect a game event to an action. These blocks run when you press PLAY—no scripting required.</p><div class="logic-block-list"></div><button class="add-logic" id="addLogicBtn">＋ Add behaviour block</button><div class="logic-note">Current actions: rotate, move up/down and pulse. More gameplay blocks (collisions, score, UI and audio) are planned for later versions.</div>`;
  const list = target.querySelector('.logic-block-list');
  if (!logic.length) { const empty = document.createElement('div'); empty.className = 'panel-empty-row'; empty.textContent = 'No behaviours yet. Add your first block.'; list.appendChild(empty); }
  logic.forEach((block, index) => {
    const card = document.createElement('div'); card.className = 'logic-block';
    card.innerHTML = `<div class="logic-block-head"><span class="event-pill">WHEN PLAY STARTS</span><button class="logic-delete" aria-label="Remove behaviour">×</button></div><div class="logic-row"><span>DO</span><select class="logic-action"><option value="rotate">Rotate</option><option value="move">Move up and down</option><option value="pulse">Pulse scale</option></select><input class="logic-speed" type="number" min="0.1" max="5" step="0.1" value="${fmt(block.speed ?? 1)}" aria-label="Speed"><span>×</span></div>`;
    const select = card.querySelector('.logic-action'); select.value = block.action || 'rotate';
    select.addEventListener('change', () => { block.action = select.value; markDirty(); });
    card.querySelector('.logic-speed').addEventListener('change', e => { block.speed = THREE.MathUtils.clamp(Number(e.target.value) || 1, .1, 5); markDirty(); });
    card.querySelector('.logic-delete').addEventListener('click', () => { logic.splice(index, 1); renderAllPanels(); markDirty(); }); list.appendChild(card);
  });
  target.querySelector('#addLogicBtn').addEventListener('click', () => { logic.push({ action: 'rotate', speed: 1 }); object.userData.yhub.logic = logic; markDirty(); renderAllPanels(); toast('Behaviour block added.'); });
}
function runLogic(now) {
  const elapsed = (now - state.playStartedAt) / 1000;
  state.objects.forEach(object => {
    const blocks = getLogic(object);
    blocks.forEach((block, i) => {
      const speed = Number(block.speed) || 1;
      if (!object.userData.playStart) object.userData.playStart = { y: object.position.y, x: object.rotation.x, yRot: object.rotation.y, z: object.rotation.z, sx: object.scale.x, sy: object.scale.y, sz: object.scale.z };
      const start = object.userData.playStart;
      if (block.action === 'rotate') object.rotation.y = start.yRot + elapsed * speed;
      if (block.action === 'move') object.position.y = start.y + Math.sin(elapsed * speed * 2) * .65;
      if (block.action === 'pulse') { const scale = 1 + Math.sin(elapsed * speed * 2.4) * .14; object.scale.set(start.sx * scale, start.sy * scale, start.sz * scale); }
    });
  });
}
function togglePlay(force) {
  const next = typeof force === 'boolean' ? force : !state.playMode;
  if (next === state.playMode) return;
  state.playMode = next;
  if (next) { transform.detach(); orbit.enabled = true; state.playStartedAt = performance.now(); state.objects.forEach(o => { delete o.userData.playStart; }); $('playBtn').classList.add('is-playing'); $('playLabel').textContent = 'STOP'; $('playBtn').querySelector('.play-symbol').textContent = '■'; $('playOverlay').classList.add('visible'); $('viewportStatus').textContent = 'PLAYING'; toast('Play mode started.'); }
  else { state.objects.forEach(o => { if (o.userData.playStart) { const s = o.userData.playStart; o.position.y = s.y; o.rotation.set(s.x, s.yRot, s.z); o.scale.set(s.sx, s.sy, s.sz); delete o.userData.playStart; } }); $('playBtn').classList.remove('is-playing'); $('playLabel').textContent = 'PLAY'; $('playBtn').querySelector('.play-symbol').textContent = '▶'; $('playOverlay').classList.remove('visible'); $('viewportStatus').textContent = 'READY'; if (state.selected) transform.attach(state.selected); toast('Play mode stopped.'); }
}

function renderAllPanels() {
  renderHierarchy($('desktopHierarchyList')); renderInspector($('desktopInspectorContent')); renderLogic($('desktopLogicContent'));
  renderMobilePanel();
}
function setMobilePanel(panel, open = true) {
  state.activeMobilePanel = panel; state.sheetOpen = open;
  document.querySelectorAll('.mobile-nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.mobilePanel === panel));
  $('mobileSheet').classList.toggle('open', open); $('mobileSheet').classList.toggle('collapsed', !open);
  renderMobilePanel();
}
function renderMobilePanel() {
  const panel = $('mobileSheetContent'); if (!panel) return;
  const mode = state.activeMobilePanel;
  $('mobileSheetTitle').textContent = mode === 'scene' ? 'Scene hierarchy' : mode === 'assets' ? 'Asset library' : mode === 'inspector' ? 'Object inspector' : 'Visual logic';
  $('mobileEyebrow').textContent = mode === 'scene' ? 'YOUR WORLD' : mode === 'assets' ? 'PROJECT FILES' : mode === 'inspector' ? 'OBJECT SETTINGS' : 'NO-CODE BEHAVIOUR';
  panel.innerHTML = '';
  if (mode === 'scene') {
    const root = document.createElement('div'); root.className = 'scene-root'; root.innerHTML = `<span class="tree-caret">⌄</span><span class="tree-icon">◈</span><span>Scene</span><span class="root-count">${state.objects.length}</span>`; panel.appendChild(root);
    const list = document.createElement('div'); list.className = 'hierarchy-list'; panel.appendChild(list); renderHierarchy(list);
    const actions = document.createElement('div'); actions.className = 'asset-toolbar'; actions.innerHTML = `<button class="asset-import" type="button">＋ Add object</button><button class="asset-import" type="button">⇧ Import model</button>`;
    actions.children[0].addEventListener('click', () => $('addDialog').showModal()); actions.children[1].addEventListener('click', importAssets); panel.appendChild(actions);
  } else if (mode === 'assets') renderAssets(panel);
  else if (mode === 'inspector') renderInspector(panel);
  else renderLogic(panel);
}
function renderAllProperties() { renderInspector($('desktopInspectorContent')); if (state.activeMobilePanel === 'inspector') renderMobilePanel(); }

function serializeProject() {
  return {
    format: 'YHUB_PROJECT', version: 1, projectName: state.projectName, savedAt: new Date().toISOString(),
    objects: state.objects.map(o => ({ type: o.userData.yhub?.type || 'cube', id: o.userData.yhub?.id || newId(), name: o.name, assetId: o.userData.yhub?.assetId || null,
      position: o.position.toArray(), rotation: o.rotation.toArray(), scale: o.scale.toArray(), visible: o.visible,
      color: o.material?.color ? `#${o.material.color.getHexString()}` : null, roughness: o.material?.roughness ?? .6, logic: getLogic(o) }))
  };
}
let isDirty = false;
function markDirty() {
  isDirty = true; $('saveState').innerHTML = '<i style="background:#f0b95f"></i> Unsaved changes';
  clearTimeout(state.saveTimer); state.saveTimer = setTimeout(() => saveProject(false), 1000);
}
async function saveProject(showMessage = true) {
  state.projectName = $('projectName').value.trim() || 'Untitled project';
  const project = serializeProject();
  try { await dbPut('projects', { id: 'active', project }); isDirty = false; $('saveState').innerHTML = '<i></i> Saved on device'; if (showMessage) toast('Project saved on this device.'); }
  catch (error) { console.error(error); toast('Could not save locally. Check browser storage.', 'error'); }
}
async function loadLocalProject() {
  try {
    const stored = await dbGet('projects', 'active');
    if (stored?.project) { await restoreProject(stored.project, false); }
    else { renderAllPanels(); }
  } catch (e) { console.warn(e); renderAllPanels(); }
}
async function restoreProject(project, showMessage = true) {
  if (!project || project.format !== 'YHUB_PROJECT') throw new Error('This is not a Y HUB project file.');
  state.objects.slice().forEach(o => scene.remove(o)); state.objects = []; state.logic.clear(); transform.detach();
  state.projectName = project.projectName || 'Imported Project'; $('projectName').value = state.projectName;
  state.assets = await dbGetAll('assets');
  for (const item of (project.objects || [])) {
    let object;
    if (item.type === 'model' && item.assetId) {
      const asset = state.assets.find(a => a.id === item.assetId);
      if (asset) { object = await loadModelObject(asset, false); }
      else { toast(`Missing model asset: ${item.name}`, 'warn'); continue; }
    } else if (item.type === 'pointLight') object = new THREE.PointLight(0xffffff, 7, 15);
    else if (item.type === 'camera') object = new THREE.PerspectiveCamera(50, 1, .1, 500);
    else object = makeShape(item.type) || makeShape('cube');
    if (!object) continue;
    object.name = item.name || object.name; object.position.fromArray(item.position || [0,0,0]); object.rotation.fromArray(item.rotation || [0,0,0]); object.scale.fromArray(item.scale || [1,1,1]); object.visible = item.visible !== false;
    if (item.color && object.material?.color) object.material.color.set(item.color);
    if (object.material && item.roughness !== undefined) object.material.roughness = item.roughness;
    object.userData.yhub = { ...(object.userData.yhub || {}), type: item.type, id: item.id || newId(), assetId: item.assetId || undefined, logic: item.logic || [] }; object.userData.editorObject = true;
    state.logic.set(object.userData.yhub.id, item.logic || []); scene.add(object); state.objects.push(object);
  }
  selectObject(state.objects[0] || null); await saveProject(false); renderAllPanels(); if (showMessage) toast('Project opened.');
}
async function exportProject() {
  await saveProject(false);
  const project = serializeProject();
  // Include asset data in this portable JSON export so it can move between devices.
  const assets = await dbGetAll('assets');
  const packedAssets = [];
  for (const asset of assets) packedAssets.push({ id: asset.id, name: asset.name, type: asset.type, kind: asset.kind, size: asset.size, dataUrl: await blobToDataURL(asset.blob) });
  const payload = { ...project, assets: packedAssets };
  downloadBlob(new Blob([JSON.stringify(payload)], { type: 'application/json' }), `${safeName(state.projectName)}.yhub`);
  toast('Project export created.');
}
function downloadBlob(blob, filename) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
function blobToDataURL(blob) { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); }); }
function dataURLToBlob(url) { const [head, data] = url.split(','); const mime = head.match(/:(.*?);/)?.[1] || 'application/octet-stream'; const binary = atob(data); const bytes = new Uint8Array(binary.length); for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i); return new Blob([bytes], {type:mime}); }
async function openProjectFile(file) {
  const text = await file.text(); const project = JSON.parse(text);
  if (project.format !== 'YHUB_PROJECT') throw new Error('Unsupported project format.');
  if (Array.isArray(project.assets) && project.assets.length) {
    await dbClear('assets');
    for (const item of project.assets) await dbPut('assets', { id: item.id, name: item.name, type: item.type, kind: item.kind, size: item.size, blob: dataURLToBlob(item.dataUrl) });
  }
  await restoreProject(project, true);
}

function classifyAsset(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (['glb','gltf','obj','stl'].includes(ext)) return 'model';
  if (['png','jpg','jpeg','webp','avif'].includes(ext)) return 'image';
  if (['mp3','wav','ogg','m4a'].includes(ext)) return 'audio';
  if (['mp4','webm','mov'].includes(ext)) return 'video';
  return 'file';
}
function importAssets() { if (state.playMode) return toast('Stop Play Mode before importing.', 'warn'); $('assetFileInput').click(); }
$('assetFileInput').addEventListener('change', async e => {
  const files = Array.from(e.target.files || []); e.target.value = '';
  if (!files.length) return;
  for (const file of files) {
    const asset = { id: newId(), name: file.name, type: file.type || 'application/octet-stream', kind: classifyAsset(file), size: file.size, blob: file };
    try { await dbPut('assets', asset); state.assets.push(asset); if (asset.kind === 'model') { await useModelAsset(asset); } }
    catch (err) { console.error(err); toast(`Could not import ${file.name}.`, 'error'); }
  }
  renderAllPanels(); toast(`${files.length} asset${files.length === 1 ? '' : 's'} imported.`);
});
async function useModelAsset(asset) {
  try { const model = await loadModelObject(asset, true); if (model) addModelToScene(model, asset); }
  catch (error) { console.error(error); toast(`Could not load ${asset.name}: ${error.message || 'unsupported model'}`, 'error'); }
}
async function loadModelObject(asset, shouldFrame = true) {
  const extension = asset.name.split('.').pop().toLowerCase(); const buffer = await asset.blob.arrayBuffer();
  let model;
  if (extension === 'glb' || extension === 'gltf') {
    const gltf = await new Promise((resolve, reject) => gltfLoader.parse(buffer, '', resolve, reject)); model = gltf.scene || gltf.scenes[0];
    if (gltf.animations?.length) model.userData.animationsAvailable = true;
  } else if (extension === 'obj') {
    const text = new TextDecoder().decode(buffer); model = objLoader.parse(text);
  } else if (extension === 'stl') {
    const geometry = stlLoader.parse(buffer); const mesh = new THREE.Mesh(geometry, makeMaterial('#9baec5')); model = new THREE.Group(); model.add(mesh);
  } else throw new Error('Use GLB, glTF, OBJ or STL for 3D models.');
  model.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; if (!child.material) child.material = makeMaterial(); } });
  model.userData.yhub = { type: 'model', id: newId(), assetId: asset.id, logic: [] };
  if (shouldFrame) { const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3()); const maxSide = Math.max(size.x,size.y,size.z); if (maxSide > 0) model.scale.multiplyScalar(2/maxSide); const b2 = new THREE.Box3().setFromObject(model); model.position.y -= b2.min.y; }
  return model;
}

function recordHistory() {
  // Lightweight object-level history. Keep 25 snapshots to avoid unbounded memory growth.
  try { state.undo.push(serializeProject()); if (state.undo.length > 25) state.undo.shift(); state.redo = []; updateHistoryButtons(); } catch (e) { console.warn(e); }
}
function updateHistoryButtons() { $('undoBtn').disabled = state.undo.length < 2; $('redoBtn').disabled = state.redo.length === 0; }
async function goUndo() { if (state.undo.length < 2) return; const current = state.undo.pop(); state.redo.push(current); const previous = state.undo.at(-1); await restoreProject(previous, false); updateHistoryButtons(); }
async function goRedo() { if (!state.redo.length) return; const next = state.redo.pop(); state.undo.push(next); await restoreProject(next, false); updateHistoryButtons(); }

// UI wiring.
document.querySelectorAll('[data-transform]').forEach(btn => btn.addEventListener('click', () => setTransformMode(btn.dataset.transform)));
$('addCubeBtn').addEventListener('click', () => addObject('cube')); $('addSphereBtn').addEventListener('click', () => addObject('sphere')); $('addPlaneBtn').addEventListener('click', () => addObject('plane'));
$('addMoreBtn').addEventListener('click', () => $('addDialog').showModal()); $('hierarchyAddBtn').addEventListener('click', () => $('addDialog').showModal());
document.querySelectorAll('[data-add-shape]').forEach(btn => btn.addEventListener('click', () => { $('addDialog').close(); addObject(btn.dataset.addShape); }));
$('welcomeCubeBtn').addEventListener('click', () => addObject('cube')); $('welcomeImportBtn').addEventListener('click', importAssets);
$('focusBtn').addEventListener('click', focusSelected); $('cameraHomeBtn').addEventListener('click', resetCamera); $('gridBtn').addEventListener('click', () => { state.showGrid = !state.showGrid; grid.visible = state.showGrid; axes.visible = state.showGrid; $('gridBtn').classList.toggle('active', state.showGrid); });
$('fullscreenBtn').addEventListener('click', async () => { try { if (!document.fullscreenElement) await $('viewportWrap').requestFullscreen(); else await document.exitFullscreen(); } catch { toast('Fullscreen is not available here.', 'warn'); } });
$('playBtn').addEventListener('click', () => togglePlay()); $('stopPlayBtn').addEventListener('click', () => togglePlay(false));
$('moreBtn').addEventListener('click', () => $('moreDialog').showModal());
$('saveProjectBtn').addEventListener('click', async () => { $('moreDialog').close(); await saveProject(true); });
$('exportProjectBtn').addEventListener('click', async () => { $('moreDialog').close(); try { await exportProject(); } catch (e) { console.error(e); toast('Export failed.', 'error'); } });
$('openProjectBtn').addEventListener('click', () => { $('moreDialog').close(); $('projectFileInput').click(); });
$('importAssetMenuBtn').addEventListener('click', () => { $('moreDialog').close(); importAssets(); });
$('projectFileInput').addEventListener('change', async e => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { await openProjectFile(file); } catch (err) { console.error(err); toast(err.message || 'Could not open project.', 'error'); } });
$('projectName').addEventListener('change', () => { state.projectName = $('projectName').value.trim() || 'Untitled project'; markDirty(); });
document.querySelectorAll('.inspector-tab').forEach(btn => btn.addEventListener('click', () => { document.querySelectorAll('.inspector-tab').forEach(b => b.classList.toggle('active', b === btn)); $('desktopInspectorContent').classList.toggle('hidden', btn.dataset.rightTab !== 'inspector'); $('desktopLogicContent').classList.toggle('hidden', btn.dataset.rightTab !== 'logic'); }));
document.querySelectorAll('[data-mobile-panel]').forEach(btn => btn.addEventListener('click', () => setMobilePanel(btn.dataset.mobilePanel, true)));
$('closeSheetBtn').addEventListener('click', () => setMobilePanel(state.activeMobilePanel, false)); $('sheetHandle').addEventListener('click', () => setMobilePanel(state.activeMobilePanel, !state.sheetOpen));
document.querySelectorAll('[data-close-dialog]').forEach(btn => btn.addEventListener('click', () => $(btn.dataset.closeDialog).close()));
$('undoBtn').addEventListener('click', goUndo); $('redoBtn').addEventListener('click', goRedo);

// Tap/click a mesh in the viewport to select it. Ignore transform gizmo interactions.
const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2(); let pointerDown = null;
renderer.domElement.addEventListener('pointerdown', e => { pointerDown = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (state.playMode || !pointerDown || Math.hypot(e.clientX-pointerDown.x, e.clientY-pointerDown.y) > 8 || transform.dragging) { pointerDown = null; return; }
  const rect = renderer.domElement.getBoundingClientRect(); pointer.x = ((e.clientX-rect.left)/rect.width)*2-1; pointer.y = -((e.clientY-rect.top)/rect.height)*2+1;
  raycaster.setFromCamera(pointer, camera); const hits = raycaster.intersectObjects(state.objects, true);
  if (hits.length) { let obj = hits[0].object; while (obj.parent && !obj.userData.editorObject) obj = obj.parent; if (obj.userData.editorObject) selectObject(obj); }
  pointerDown = null;
});
window.addEventListener('beforeunload', () => { if (isDirty) { /* IndexedDB autosave is scheduled on edits. */ } });

// Start with stored project. Add a first history snapshot after it is restored.
(async () => {
  try { await loadLocalProject(); if (!state.objects.length) { $('viewportStatus').textContent = 'READY'; } state.undo = [serializeProject()]; updateHistoryButtons(); }
  catch (e) { console.error(e); toast('Starting a new project.'); renderAllPanels(); }
  if (window.matchMedia('(max-width: 820px)').matches) setMobilePanel('scene', false);
  else renderAllPanels();
})();

// Small visual cue when the user selects an item from the mobile scene list.
window.addEventListener('orientationchange', () => setTimeout(resizeRenderer, 250));
