// The 3D file formats on the File menu; what writes them (formats.ts) loads on the first export.
export type Format3D = 'skp' | 'dxf' | 'fbx' | 'obj' | 'dae' | 'stl' | 'glb';
export const FORMATS_3D: { id: Format3D; label: string; note: string }[] = [
  { id: 'skp', label: 'SketchUp (.skp)', note: 'SketchUp 2021 and later' },
  { id: 'dxf', label: 'AutoCAD DXF (.dxf)', note: 'opens in AutoCAD; save as DWG there' },
  { id: 'fbx', label: 'FBX (.fbx)', note: '3ds Max, Maya, Cinema 4D, Blender, Unreal, Unity' },
  { id: 'obj', label: 'OBJ (.obj)', note: 'any 3D app' },
  { id: 'dae', label: 'COLLADA (.dae)', note: 'SketchUp, Vectorworks, Blender' },
  { id: 'stl', label: 'STL (.stl)', note: 'geometry only, for 3D printing and CAD' },
  { id: 'glb', label: 'glTF binary (.glb)', note: 'web, Blender, Unreal, Unity' },
];
