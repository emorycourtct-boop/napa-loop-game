import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// One place to make a GLB loader.
// - meshopt (house standard for the *_web.glb files) + WebP textures (three's GLTFLoader reads EXT_texture_webp by itself)
// - Draco as a fallback for the few files that use it (decoder files are local in lib/addons/libs/draco/, only fetched if a Draco file is loaded)
let draco = null;
export function gltfLoader() {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  if (!draco) { draco = new DRACOLoader(); draco.setDecoderPath(new URL('../lib/addons/libs/draco/', import.meta.url).href); }
  l.setDRACOLoader(draco);
  return l;
}

// The *_web.glb models keep their LOD copies (name_LOD0 / _LOD1 / _LOD2) and collider meshes in one file: show only LOD0.
export function keepLod0(root) {
  const drop = [];
  root.traverse((o) => { if (/_LOD[1-9]$/.test(o.name) || /-col|_col(only)?$|convcolonly/i.test(o.name)) drop.push(o); });
  for (const o of drop) o.parent && o.parent.remove(o);
  return root;
}
