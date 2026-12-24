import { cpSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const repo = fileURLToPath(new URL('../', import.meta.url));
const preview = fileURLToPath(new URL('../../local-preview/dist/', import.meta.url));
const dist = join(repo, 'dist');

if (!existsSync(join(dist, 'index.html')) || !existsSync(preview)) {
  throw new Error('Build PocketAlbum and start the local preview before syncing.');
}

// Copy assets first so the new HTML never points to a missing bundle.
cpSync(join(dist, 'assets'), join(preview, 'assets'), { recursive: true });
if (existsSync(join(dist, 'specimens', 'test-vdb'))) {
  cpSync(join(dist, 'specimens', 'test-vdb'), join(preview, 'specimens', 'test-vdb'), { recursive: true });
}
copyFileSync(join(dist, 'index.html'), join(preview, 'index.html'));
console.log('Local PocketAlbum preview updated.');
