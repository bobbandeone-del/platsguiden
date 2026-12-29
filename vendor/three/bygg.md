# three.js 0.188.0, bara det som ar.js använder

`three.min.js` är byggd så här. Lägg till namnet i listan om `ar.js` behöver något mer, och höj `?v=` i `ar.js`.

```
npm i three@0.188.0 esbuild
echo "export { ...namnen som står sist i three.min.js... } from 'three'" > in.js
npx esbuild in.js --bundle --minify --format=esm --outfile=three.min.js
```
