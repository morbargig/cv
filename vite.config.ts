import { defineConfig, type Plugin } from 'vite';

// A public CV visit must not load authentication or editor code.
const publicBundleBoundary: Plugin = {
  name: 'public-bundle-boundary',
  generateBundle(_options, bundle) {
    const visited = new Set<string>();
    const visit = (file: string) => {
      if (visited.has(file)) return;
      visited.add(file);
      const chunk = bundle[file];
      if (!chunk || chunk.type !== 'chunk') return;
      for (const module of Object.keys(chunk.modules)) {
        if (/\/src\/admin\/|\/node_modules\/(?:@firebase|firebase)\//.test(module)) {
          throw new Error(`Admin/Firebase code leaked into the public bundle: ${module}`);
        }
      }
      chunk.imports.forEach(visit);
    };
    for (const chunk of Object.values(bundle)) {
      if (chunk.type === 'chunk' && chunk.isEntry) visit(chunk.fileName);
    }
  },
};

export default defineConfig({
  base: '/cv/',
  plugins: [publicBundleBoundary],
  build: { target: 'es2022' },
});
