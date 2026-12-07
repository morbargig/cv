import { defineConfig, type Plugin } from 'vite';
import { cpSync, mkdirSync } from 'node:fs';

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
        if (/\/src\/admin\/|\/node_modules\/(?:@firebase|firebase|pdfjs-dist)\//.test(module)) {
          throw new Error(`Optional admin/PDF engine code leaked into the public bundle: ${module}`);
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
  plugins: [publicBundleBoundary, {
    name: 'pdf-support-assets',
    configResolved() {
      mkdirSync('public/pdf', { recursive: true });
      for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
        cpSync(`node_modules/pdfjs-dist/${folder}`, `public/pdf/${folder}`, { recursive: true });
      }
      cpSync('node_modules/pdfjs-dist/LICENSE', 'public/pdf/LICENSE');
    },
  }],
  build: { target: 'es2022' },
});
