import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import {releaseReferenceHolds} from './src/referenceImageRelease';
import {defineConfig,type Plugin} from 'vite';

function omitHeldReferenceImages():Plugin {
  let output:string;
  return {name:'pocketalbum-release-image-holds',apply:'build',configResolved(config){output=path.resolve(config.root,config.build.outDir);},closeBundle(){
    for(const held of releaseReferenceHolds){
      const target=path.resolve(output,held.slice(1));
      if(!target.startsWith(output+path.sep))throw new Error('Invalid reference hold path');
      fs.rmSync(target,{force:true});
    }
  }};
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(),omitHeldReferenceImages()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
