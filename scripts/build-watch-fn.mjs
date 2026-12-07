// Construit supabase/functions/watch/engine.js : le moteur de l'app (src/engine/watch.ts)
// en un seul fichier, importé par l'Edge Function. Relancer après tout changement du moteur :
//   npm run build:watch
import { build } from 'rolldown';

await build({
  input: 'src/engine/watch.ts',
  platform: 'neutral',
  output: {
    file: 'supabase/functions/watch/engine.js',
    format: 'esm',
    banner: '// Fichier généré par scripts/build-watch-fn.mjs depuis src/engine/ : ne pas modifier à la main.',
  },
});
console.log('supabase/functions/watch/engine.js construit');
