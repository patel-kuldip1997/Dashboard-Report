import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

async function handleImageProxyRequest(req, res) {
  try {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const targetUrl = parsedUrl.searchParams.get('url');
    if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
      res.statusCode = 400;
      res.end('Missing or invalid url parameter');
      return;
    }

    const response = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      }
    });
    if (!response.ok) {
      res.statusCode = response.status;
      res.end(`Upstream error: ${response.statusText}`);
      return;
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    if (!contentType.toLowerCase().startsWith('image/') && !contentType.toLowerCase().includes('octet-stream')) {
      res.statusCode = 415;
      res.end(`Upstream did not return an image (${contentType})`);
      return;
    }

    const buffer = await response.arrayBuffer();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(Buffer.from(buffer));
  } catch (err) {
    res.statusCode = 500;
    res.end(err.message || 'Error fetching image');
  }
}

// Local plugin to proxy cross-origin images for photo viewing and PDF generation
function imageProxyPlugin() {
  return {
    name: 'image-proxy-plugin',
    configureServer(server) {
      server.middlewares.use('/api/image-proxy', handleImageProxyRequest);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/image-proxy', handleImageProxyRequest);
    }
  };
}

// Ensures direct navigation/refresh on /amul (and any SPA subpath) works in static production hosts
function spaRouteFallbackPlugin() {
  return {
    name: 'spa-route-fallback-plugin',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) return;
      const html = fs.readFileSync(indexFile, 'utf8');
      fs.writeFileSync(path.join(distDir, '404.html'), html);
      const amulDir = path.join(distDir, 'amul');
      fs.mkdirSync(amulDir, { recursive: true });
      fs.writeFileSync(path.join(amulDir, 'index.html'), html);
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), imageProxyPlugin(), spaRouteFallbackPlugin()],
  server: {
    host: true, // Listen on all local IPs
    proxy: {
      '/google-maps': {
        target: 'https://maps.googleapis.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/google-maps/, '')
      }
    }
  }
})
