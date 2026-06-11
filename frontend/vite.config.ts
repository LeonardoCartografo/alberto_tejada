import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // chunks vendor cacheables. leaflet + leaflet.heat + react-leaflet caen
        // todos en 'leaflet-vendor' (heat extiende el global L por side-effect).
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('react-router'))
            return 'react-vendor';
          if (id.includes('leaflet')) return 'leaflet-vendor';
          if (id.includes('@tanstack')) return 'query-vendor';
        },
      },
    },
  },
  server: {
    proxy: {
      // proxea las rutas del backend al server local en dev.
      // El frontend usa fetch con rutas relativas (`API = ""`).
      '/capas':          { target: 'http://localhost:3000', changeOrigin: true },
      '/raster':         { target: 'http://localhost:3000', changeOrigin: true },
      '/rasters':        { target: 'http://localhost:3000', changeOrigin: true },
      '/organizaciones': { target: 'http://localhost:3000', changeOrigin: true },
      '/galeria':        { target: 'http://localhost:3000', changeOrigin: true },
      '/archivos':       { target: 'http://localhost:3000', changeOrigin: true },
      '/logos':          { target: 'http://localhost:3000', changeOrigin: true },
      // Regex (no prefijo): matchea /recoleccion y /recoleccion/* pero NO la ruta
      // SPA /recoleccion-datos (que debe servir el index.html del front).
      '^/recoleccion(?:/|$)': { target: 'http://localhost:3000', changeOrigin: true },
      '/candidatos':     { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
})
