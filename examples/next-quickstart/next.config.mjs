import { fileURLToPath } from 'node:url';

export default {
  turbopack: { root: fileURLToPath(new URL('../..', import.meta.url)) },
  async rewrites() {
    const backend = new URL(process.env.KESTREL_EXAMPLE_ORIGIN || 'http://127.0.0.1:8080').origin;
    return [
      { source: '/kestrel/:path*', destination: backend + '/kestrel/:path*' },
      { source: '/api/confirmation', destination: backend + '/api/confirmation' },
    ];
  },
};
