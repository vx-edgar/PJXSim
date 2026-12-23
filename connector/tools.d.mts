// Types for tools.mjs (the app's tests import it).
export interface ToolDef { name: string; description: string; inputSchema: Record<string, unknown>; file?: 'read-text' | 'read-base64' | 'write'; ext?: string; }
export const TOOLS: ToolDef[];
export const INSTRUCTIONS: string;
