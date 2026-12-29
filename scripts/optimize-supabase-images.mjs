/**
 * Optimizes existing non-WebP or oversized images in Supabase Storage
 * by resizing to max 1600x1600 and converting to WebP (~82% quality),
 * then updating the media & services tables.
 *
 * Usage:
 *   node scripts/optimize-supabase-images.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.resolve('.env'));
loadEnvFile(path.resolve('.env.local'));

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const { data: rows, error } = await supabase
    .from('media')
    .select('id, storage_path, public_url, filename, mime_type, size_bytes')
    .eq('type', 'image')
    .order('created_at', { ascending: true });

  if (error) throw error;

  const targets = (rows || []).filter(
    (r) => r.mime_type !== 'image/webp' || (r.size_bytes && r.size_bytes > 500_000)
  );

  console.log(`Found ${rows.length} total images; optimizing ${targets.length} images...`);

  let totalBefore = 0;
  let totalAfter = 0;
  let optimizedCount = 0;
  let failedCount = 0;

  for (const row of targets) {
    try {
      const resp = await fetch(row.public_url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching ${row.public_url}`);
      const inputBuf = Buffer.from(await resp.arrayBuffer());
      totalBefore += inputBuf.length;

      const { data: webpBuf, info } = await sharp(inputBuf)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });

      totalAfter += webpBuf.length;

      const newStoragePath = row.storage_path.replace(/\.[^.]+$/, '.webp');
      const newFilename = (row.filename || path.basename(newStoragePath)).replace(/\.[^.]+$/, '.webp');

      const { error: upErr } = await supabase.storage
        .from('site-media')
        .upload(newStoragePath, webpBuf, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: true,
        });

      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('site-media').getPublicUrl(newStoragePath);
      const newPublicUrl = urlData.publicUrl;

      const { error: dbErr } = await supabase
        .from('media')
        .update({
          storage_path: newStoragePath,
          public_url: newPublicUrl,
          filename: newFilename,
          mime_type: 'image/webp',
          size_bytes: webpBuf.length,
          width: info.width,
          height: info.height,
        })
        .eq('id', row.id);

      if (dbErr) throw dbErr;

      // Keep services.cover_image_url in sync if this image is a service cover
      await supabase
        .from('services')
        .update({ cover_image_url: newPublicUrl })
        .eq('cover_media_id', row.id);

      // Remove old non-webp file if storage path changed
      if (row.storage_path !== newStoragePath) {
        await supabase.storage.from('site-media').remove([row.storage_path]);
      }

      optimizedCount++;
      if (optimizedCount % 10 === 0 || optimizedCount === targets.length) {
        console.log(`Progress: ${optimizedCount}/${targets.length} optimized...`);
      }
    } catch (err) {
      failedCount++;
      console.error(`Failed ${row.filename || row.id}:`, err.message);
    }
  }

  console.log('=== Optimization Complete ===');
  console.log(`Optimized: ${optimizedCount}, Failed: ${failedCount}`);
  console.log(`Total size before: ${(totalBefore / 1048576).toFixed(2)} MB`);
  console.log(`Total size after:  ${(totalAfter / 1048576).toFixed(2)} MB`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
