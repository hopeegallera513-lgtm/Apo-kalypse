import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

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

export default defineConfig({
  plugins: [react(), tailwindcss(), disableHmrClientConnectPlugin()],
  server: {
    hmr: false,
    ws: false,
  },
});
