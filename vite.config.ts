import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

function disableHmrClientConnectPlugin(): Plugin {
  return {
    name: 'disable-hmr-client-connect',
    apply: 'serve',
    transform(code, id) {
      if (id.includes('vite/dist/client/client.mjs') || code.includes('createHMRHandler(handleMessage)')) {
        return {
          code: code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket connection disabled */'
            )
            .replace(
              'setupForwardConsoleHandler(transport, forwardConsole);',
              '/* Console forwarding disabled without HMR WebSocket */'
            ),
          map: null,
        };
      }
      return null;
    },
  };
}

function threeShimPlugin(): Plugin {
  return {
    name: 'three-shim-plugin',
    resolveId(source) {
      if (source === 'three' || source.startsWith('three/')) {
        return path.resolve(__dirname, 'src/three-shim.ts');
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), disableHmrClientConnectPlugin(), threeShimPlugin()],
  server: {
    hmr: false,
    ws: false,
  },
});
