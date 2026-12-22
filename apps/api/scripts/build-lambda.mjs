// Builds the Lambda package into dist-lambda/ (zip it afterwards: see docs/deploy.md).
// Run after `nest build` (the `build:lambda` script does both).
//
// Why bundle the compiled dist/ and not src/: esbuild does not emit the decorator metadata Nest's
// dependency injection reads. `nest build` (tsc) does, so esbuild only bundles its JavaScript output.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';

const out = 'dist-lambda';
if (!existsSync('dist/src/lambda.js')) throw new Error('dist/src/lambda.js not found: run `nest build` first');
rmSync(out, { recursive: true, force: true });

// argon2 loads a native binary at runtime, which cannot be bundled. It ships next to the bundle.
const NATIVE = ['argon2'];

// Optional Nest peer packages. Nest loads them lazily, only for features we don't use (microservices,
// websockets, validation pipes, ORM health indicators), so they are left out instead of bundled.
const NOT_USED = [
  '@mikro-orm/core',
  '@nestjs/axios',
  '@nestjs/microservices',
  '@nestjs/microservices/*',
  '@nestjs/mongoose',
  '@nestjs/sequelize',
  '@nestjs/typeorm',
  '@nestjs/websockets',
  '@nestjs/websockets/*',
  'class-transformer',
  'class-validator',
];

const result = await build({
  entryPoints: ['dist/src/lambda.js'],
  outfile: join(out, 'index.js'),
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  external: [...NATIVE, ...NOT_USED],
  // Keep class and function names: Nest uses them for log contexts and error messages.
  keepNames: true,
  minifyWhitespace: true,
  minifySyntax: true,
  sourcemap: 'linked',
  legalComments: 'none',
  logLevel: 'info',
  metafile: true,
});

// Copy argon2 and the two packages its JavaScript needs at runtime, following pnpm's symlinks.
const require = createRequire(import.meta.url);
const argonDir = dirname(require.resolve('argon2/package.json'));
const argonRequire = createRequire(join(argonDir, 'package.json'));
const runtimePackages = [argonDir, ...['@phc/format', 'node-gyp-build'].map((name) => dirname(argonRequire.resolve(`${name}/package.json`)))];
for (const dir of runtimePackages) {
  const name = dir.split(/[\\/]node_modules[\\/]/).pop().replaceAll('\\', '/');
  const target = join(out, 'node_modules', name);
  mkdirSync(dirname(target), { recursive: true });
  // Skip C sources and prebuilt binaries for other platforms: Lambda runs Linux (x64 or arm64).
  cpSync(dir, target, {
    recursive: true,
    dereference: true,
    filter: (src) => {
      const rel = relative(dir, src).replaceAll('\\', '/');
      return !/^(node_modules|argon2\/(src|include)|binding\.gyp|argon2\.cpp|prebuilds\/(darwin|win32|freebsd))/.test(rel);
    },
  });
}

const size = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((sum, e) => sum + (e.isDirectory() ? size(join(dir, e.name)) : statSync(join(dir, e.name)).size), 0);
console.log(`dist-lambda: ${(size(out) / 1024 / 1024).toFixed(1)} MB unzipped (limit 250 MB)`);
console.log(`bundle inputs: ${Object.keys(result.metafile.inputs).length}`);
