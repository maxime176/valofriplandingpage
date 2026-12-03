// Copie les fichiers de la police Inter (licence SIL OFL) dans assets/fonts,
// pour que le site ne charge plus rien depuis Google Fonts.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'node_modules', '@fontsource', 'inter', 'files');
const dest = path.join(__dirname, '..', 'assets', 'fonts');
fs.mkdirSync(dest, { recursive: true });
for (const weight of [400, 500, 600, 700, 800]) {
  const file = `inter-latin-${weight}-normal.woff2`;
  fs.copyFileSync(path.join(src, file), path.join(dest, file));
}
fs.copyFileSync(path.join(src, '..', 'LICENSE'), path.join(dest, 'LICENSE-Inter.txt'));
