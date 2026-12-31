// Made by tools/library-files.ts at each build.
declare module 'virtual:library-files' {
  const files: {
    from: string; // where the brands' files are; '' = beside the app itself (web)
    files: Record<string, { hash: string; bytes: number; gz: number }>; // the brands that are a download
  };
  export default files;
}
declare module 'virtual:library-sizes' {
  const sizes: Record<string, number[]>; // mesh key -> min x, y, z, max x, y, z (m)
  export default sizes;
}
