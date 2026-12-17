export interface StorybookPluginInfo { id: string; stories: boolean }
export declare function findPlugins(dir: string, only?: string[]): { id: string; root: string; entry?: string; stories?: string }[];
export declare function iconPaths(plugins: { root: string }[]): Record<string, string>;
export declare function buildStorybook(opts: { plugins?: string; out: string; only?: string[] }): Promise<{ outdir: string; plugins: StorybookPluginInfo[] }>;
export declare function serveStorybook(opts: { plugins?: string; port?: number; only?: string[] }): Promise<{ url: string; plugins: StorybookPluginInfo[]; stop(): Promise<void> }>;
