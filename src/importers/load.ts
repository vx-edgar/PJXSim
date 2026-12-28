// Model and scene import: OBJ, GLB/glTF, DAE (Collada), FBX and SketchUp SKP (via openskp -> GLB).
// The file's own bytes are kept in project.assets, so a saved project is self-contained.
import * as THREE from 'three';
import type { Asset, SurfaceModel } from '../model/types';
import { fromBase64, rawBlob } from '../model/file';
import { weld } from './weld';
import { fbxUnits, guessUnits, partName } from './helper';

export const MODEL_EXTENSIONS = ['.obj', '.glb', '.gltf', '.dae', '.fbx', '.skp'];
export const SKP_HELP = "This SketchUp file couldn't be read. In SketchUp, use File → Export → 3D Model → COLLADA (.dae) and import that.";

export interface ImportedModel { object: THREE.Object3D; parts: string[]; asset: Asset; surfaceModel: Omit<SurfaceModel, 'assetId'>; }

export const extensionOf = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();

const buf = (b: Uint8Array) => (b.byteLength === b.buffer.byteLength ? b.buffer : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) as ArrayBuffer;

// A model's own pictures are never drawn (the analysis colours every surface), only that it has them matters: they are not read, as
// unpacked they take far more memory than the model (64 MB for one of 4096 x 4096).
const unread = () => ({ name: 'unread', loadTexture: async () => new THREE.Texture() });

const welded = (o: THREE.Object3D) => { o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) weld(m.geometry); }); return o; };

// Each loader is fetched the first time a file of its kind is read, so the app starts without them.
async function parse(format: string, bytes: Uint8Array): Promise<THREE.Object3D> {
  switch (format) {
    case 'obj': { const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js'); return welded(new OBJLoader().parse(new TextDecoder().decode(bytes))); }
    case 'glb': case 'gltf': {
      if (format === 'gltf' && /"uri"\s*:\s*"(?!data:)[^"]*\.bin"/.test(new TextDecoder().decode(bytes))) throw new Error('This .gltf keeps its shapes in a second file (.bin), which PJxSim can\'t reach. Export it as GLB: one file with everything in it.');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'); return (await new GLTFLoader().register(unread).parseAsync(buf(bytes), '')).scene; }
    case 'dae': {
      const { ColladaLoader } = await import('three/examples/jsm/loaders/ColladaLoader.js');
      const r = new ColladaLoader().parse(new TextDecoder().decode(bytes), '');
      if (!r?.scene) throw new Error('This COLLADA file has no scene');
      return welded(r.scene);
    }
    case 'fbx': { const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'); return welded(new FBXLoader().parse(buf(bytes), '')); }
    case 'skp': {
      let glb: Uint8Array;
      try {
        const { SkpFile, toGLB } = await import('openskp'); // big parser: loaded only when needed
        glb = toGLB(SkpFile.fromBuffer(bytes).buildScene());
      } catch { throw new Error(SKP_HELP); }
      return parse('glb', glb);
    }
    default: throw new Error(`PJxSim can't open .${format} files. Use OBJ, GLB, glTF, DAE, FBX or SKP.`);
  }
}

export const parseEmbedded = async (a: Asset) => parse(a.format, typeof a.data === 'string' ? fromBase64(a.data) : new Uint8Array(await a.data.arrayBuffer()));

// Named meshes become separate parts, so a building's walls can be hidden or selected one by one.
export function listParts(object: THREE.Object3D): string[] {
  const names: string[] = [];
  object.updateMatrixWorld(true);
  object.traverse((o) => { if ((o as THREE.Mesh).isMesh) names.push(partName(o)); });
  return [...new Set(names)];
}

export async function loadModelFile(file: File): Promise<ImportedModel> {
  const ext = extensionOf(file.name);
  if (!MODEL_EXTENSIONS.includes(ext)) throw new Error(`PJxSim can't open ${ext || 'these'} files. Use OBJ, GLB, glTF, DAE, FBX or SKP.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = ext.slice(1);
  const object = await parse(format, bytes);
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()), extent = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(size.x)) throw new Error(`${file.name} has no geometry PJxSim can show`);
  // SketchUp (via openskp) and glTF are metres by definition; COLLADA declares its unit, applied by the loader.
  const known = format === 'skp' || format === 'glb' || format === 'gltf' || format === 'dae';
  return {
    object, parts: listParts(object),
    asset: { format, fileName: file.name, data: rawBlob([bytes]) },
    surfaceModel: { units: known ? 'm' : format === 'fbx' ? fbxUnits(object.userData.unitScaleFactor, extent) : guessUnits(extent), upAxis: 'y' },
  };
}
