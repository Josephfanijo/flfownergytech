/**
 * One-time idempotent migration script to copy existing hardcoded content
 * and public/ media into Supabase Postgres + Supabase Storage.
 *
 * Usage:
 *   node scripts/migrate-to-supabase.mjs
 *
 * Requires .env or .env.local with:
 *   VITE_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { COMPANY_INFO, SERVICES, PROJECTS_DATA, SECTORS, WORK_PROCESS } from '../src/data/companyData.js';
import { ELECTRICAL_GALLERY_MEDIA } from '../src/data/electricalGalleryData.js';
import { SOLAR_GALLERY_IMAGES } from '../src/data/solarGalleryData.js';
import { CCTV_GALLERY_MEDIA } from '../src/data/cctvGalleryData.js';
import { PROPERTY_GALLERY_IMAGES } from '../src/data/propertyGalleryData.js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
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
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function maybeCompressVideo(absPath, sizeBytes) {
  const MAX_VIDEO = 49 * 1024 * 1024;
  if (sizeBytes <= MAX_VIDEO) return { filePath: absPath, cleanup: false };
  if (!hasFfmpeg()) {
    console.warn(`SKIP (needs ffmpeg): ${path.basename(absPath)} is ${(sizeBytes / 1048576).toFixed(2)} MB (>50 MB).`);
    return null;
  }
  const tmpOut = path.join(path.dirname(absPath), `_compressed_${path.basename(absPath)}`);
  console.log(`Compressing ${path.basename(absPath)} via ffmpeg to fit under 50 MB...`);
  execFileSync('ffmpeg', [
    '-y', '-i', absPath,
    '-vcodec', 'libx264', '-crf', '26', '-preset', 'medium',
    '-vf', 'scale=-2:720',
    '-acodec', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    tmpOut,
  ], { stdio: 'inherit' });
  return { filePath: tmpOut, cleanup: true };
}

function maybeCompressImage(absPath, sizeBytes) {
  const MAX_IMG = 9.5 * 1024 * 1024;
  if (sizeBytes <= MAX_IMG) return { filePath: absPath, cleanup: false };
  if (!hasFfmpeg()) {
    console.warn(`SKIP (needs ffmpeg): ${path.basename(absPath)} is ${(sizeBytes / 1048576).toFixed(2)} MB (>10 MB).`);
    return null;
  }
  const tmpOut = path.join(path.dirname(absPath), `_compressed_${path.basename(absPath)}`);
  console.log(`Resizing ${path.basename(absPath)} via ffmpeg to fit under 10 MB...`);
  execFileSync('ffmpeg', [
    '-y', '-i', absPath,
    '-vf', 'scale=1920:-2',
    '-q:v', '3',
    tmpOut,
  ], { stdio: 'inherit' });
  return { filePath: tmpOut, cleanup: true };
}

async function uploadLocalAsset(publicRelPath, storagePath) {
  const cleanRel = publicRelPath.replace(/^\//, '');
  const absPath = path.resolve('public', cleanRel);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${absPath}`);
  }
  const stat = fs.statSync(absPath);
  const ext = path.extname(absPath).toLowerCase();
  const mime = MIME_MAP[ext] || 'application/octet-stream';

  let prepared = mime.startsWith('video/')
    ? maybeCompressVideo(absPath, stat.size)
    : maybeCompressImage(absPath, stat.size);

  if (!prepared) return null;

  try {
    const buffer = fs.readFileSync(prepared.filePath);
    const { error } = await supabase.storage.from('site-media').upload(storagePath, buffer, {
      contentType: mime,
      cacheControl: '31536000',
      upsert: true,
    });
    if (error) throw error;

    const { data } = supabase.storage.from('site-media').getPublicUrl(storagePath);
    return {
      publicUrl: data.publicUrl,
      sizeBytes: buffer.length,
      mimeType: mime,
    };
  } finally {
    if (prepared.cleanup && fs.existsSync(prepared.filePath)) {
      fs.unlinkSync(prepared.filePath);
    }
  }
}

async function run() {
  console.log('=== FLOWNERGY CMS Migration Started ===');

  // 1. Site Settings
  const { error: settingsErr } = await supabase.from('site_settings').upsert({
    key: 'main',
    company_name: COMPANY_INFO.name,
    short_name: COMPANY_INFO.shortName,
    domain: COMPANY_INFO.domain,
    tagline: COMPANY_INFO.tagline,
    company_description: COMPANY_INFO.description,
    business_email: COMPANY_INFO.email,
    business_phone: '08164223272',
    whatsapp_number: COMPANY_INFO.whatsappNumber,
    address: COMPANY_INFO.address,
    operating_hours: 'Monday – Friday: 9:00 AM – 4:00 PM',
    project_enquiry_info: 'Submit your project details for an itemized engineering quotation and technical assessment.',
    mission: COMPANY_INFO.mission,
    vision: COMPANY_INFO.vision,
    core_values: COMPANY_INFO.coreValues,
    sectors: SECTORS,
    work_process: WORK_PROCESS,
  }, { onConflict: 'key' });
  if (settingsErr) throw new Error(`Site settings upsert failed: ${settingsErr.message}`);
  console.log('✓ Site settings migrated.');

  // 2. Services
  for (let i = 0; i < SERVICES.length; i++) {
    const s = SERVICES[i];
    const storagePath = `services/${s.id}${path.extname(s.image)}`;
    const uploaded = await uploadLocalAsset(s.image, storagePath);
    let coverMediaId = null;

    if (uploaded) {
      const { data: mRow } = await supabase.from('media').upsert({
        legacy_id: `service-cover-${s.id}`,
        type: 'image',
        storage_path: storagePath,
        public_url: uploaded.publicUrl,
        title: s.title,
        alt_text: s.title,
        filename: path.basename(s.image),
        size_bytes: uploaded.sizeBytes,
        mime_type: uploaded.mimeType,
        category_slug: s.id,
        service_id: null,
        status: 'published',
      }, { onConflict: 'legacy_id' }).select('id').single();
      coverMediaId = mRow?.id || null;
    }

    await supabase.from('services').upsert({
      id: s.id,
      slug: s.id,
      title: s.title,
      short_title: s.shortTitle,
      path: s.path,
      hero_headline: s.heroHeadline,
      badge: s.badge,
      description: s.description,
      cover_image_url: uploaded?.publicUrl || s.image,
      cover_media_id: coverMediaId,
      offerings: s.offerings,
      process: s.process,
      faqs: s.faqs,
      sort_order: i,
      status: 'published',
    }, { onConflict: 'id' });
  }
  console.log(`✓ ${SERVICES.length} services migrated.`);

  // 3. Projects (PROJECTS_DATA + cctvVideoProject)
  const cctvProject = {
    id: 'proj-cctv-4cam',
    title: 'Four-Camera HD IP CCTV Surveillance Deployment',
    service: 'CCTV & Security Systems',
    category: 'cctv-security',
    location: 'Residential Estate, Nigeria',
    description:
      'Live on-site engineering footage of FLOWNERGY technical personnel carrying out a 4-camera IP surveillance deployment, including conduit piping, tamper-resistant mounting, precision alignment, and mobile live-view setup.',
    image: '/images/projects/cctv-security/cctv-video-thumbnail.jpg',
    specs: [
      '4x High-Definition IP Cameras',
      'Conduit Piping & Weatherproof Enclosures',
      'Multi-Channel NVR Storage',
      'Mobile Smartphone Live View',
    ],
  };

  const allProjects = [cctvProject, ...PROJECTS_DATA];
  const projectIdMap = new Map();

  for (let i = 0; i < allProjects.length; i++) {
    const p = allProjects[i];
    const { data: pRow, error } = await supabase.from('projects').upsert({
      legacy_id: p.id,
      title: p.title,
      slug: p.id,
      category: p.service,
      category_slug: p.category,
      location: p.location,
      description: p.description,
      specifications: p.specs || [],
      status: 'published',
      sort_order: i,
    }, { onConflict: 'legacy_id' }).select('id').single();

    if (error) {
      console.error('Project upsert error:', p.id, error.message);
      continue;
    }
    projectIdMap.set(p.id, pRow.id);
  }
  console.log(`✓ ${allProjects.length} projects migrated.`);

  // 4. Galleries Media
  const galleryGroups = [
    { cat: 'electrical-installation', items: ELECTRICAL_GALLERY_MEDIA },
    { cat: 'solar-energy', items: SOLAR_GALLERY_IMAGES },
    { cat: 'cctv-security', items: CCTV_GALLERY_MEDIA },
    { cat: 'property-management', items: PROPERTY_GALLERY_IMAGES },
  ];

  const uploadedMediaBySrc = new Map();
  let migratedMediaCount = 0;
  let skippedMediaCount = 0;

  for (const group of galleryGroups) {
    for (let i = 0; i < group.items.length; i++) {
      const item = group.items[i];
      const isVideo = item.type === 'video' || item.src.endsWith('.mp4') || item.src.endsWith('.webm');
      const storagePath = `projects/${group.cat}/${path.basename(item.src)}`;

      const uploaded = await uploadLocalAsset(item.src, storagePath);
      if (!uploaded) {
        skippedMediaCount++;
        continue;
      }

      let posterUrl = null;
      if (item.poster) {
        const posterStoragePath = `projects/${group.cat}/${path.basename(item.poster)}`;
        const posterUp = await uploadLocalAsset(item.poster, posterStoragePath);
        posterUrl = posterUp?.publicUrl || item.poster;
      }

      const { data: mRow, error } = await supabase.from('media').upsert({
        legacy_id: item.id,
        type: isVideo ? 'video' : 'image',
        storage_path: storagePath,
        public_url: uploaded.publicUrl,
        poster_url: posterUrl,
        title: item.title || item.filename || path.basename(item.src),
        description: item.description || null,
        alt_text: item.alt || item.title || 'FLOWNERGY Project Media',
        filename: item.filename || path.basename(item.src),
        size_bytes: uploaded.sizeBytes,
        mime_type: uploaded.mimeType,
        category_slug: group.cat,
        project_id: item.id === 'cctv-media-1' ? projectIdMap.get('proj-cctv-4cam') : null,
        sort_order: i,
        status: 'published',
        metadata: {
          location: item.location || null,
          specs: item.specs || null,
          duration: item.id === 'cctv-media-1' ? '01:23' : null,
        },
      }, { onConflict: 'legacy_id' }).select('id, public_url').single();

      if (!error && mRow) {
        uploadedMediaBySrc.set(item.src, mRow.id);
        migratedMediaCount++;
      }
    }
  }

  // Link project cover images
  for (const p of allProjects) {
    const dbProjId = projectIdMap.get(p.id);
    let coverId = uploadedMediaBySrc.get(p.image);
    if (!coverId && p.image) {
      const storagePath = `projects/${p.category}/${path.basename(p.image)}`;
      const up = await uploadLocalAsset(p.image, storagePath);
      if (up) {
        const { data: mRow } = await supabase.from('media').upsert({
          legacy_id: `proj-cover-${p.id}`,
          type: 'image',
          storage_path: storagePath,
          public_url: up.publicUrl,
          title: p.title,
          alt_text: p.title,
          filename: path.basename(p.image),
          size_bytes: up.sizeBytes,
          mime_type: up.mimeType,
          category_slug: p.category,
          project_id: dbProjId,
          status: 'published',
        }, { onConflict: 'legacy_id' }).select('id').single();
        coverId = mRow?.id;
      }
    }
    if (dbProjId && coverId) {
      await supabase.from('projects').update({ cover_media_id: coverId }).eq('id', dbProjId);
    }
  }

  // 5. Featured Projects (first 3 from PROJECTS_DATA)
  for (let i = 0; i < Math.min(3, PROJECTS_DATA.length); i++) {
    const dbProjId = projectIdMap.get(PROJECTS_DATA[i].id);
    if (dbProjId) {
      await supabase.from('featured_projects').upsert({
        project_id: dbProjId,
        sort_order: i,
      }, { onConflict: 'project_id' });
    }
  }

  // 6. Homepage Slides (interleaved, matching HeroSlideshow.jsx)
  const queues = [
    ELECTRICAL_GALLERY_MEDIA.filter((m) => m.type === 'image').map((m) => m.src),
    SOLAR_GALLERY_IMAGES.map((m) => m.src),
    CCTV_GALLERY_MEDIA.filter((m) => m.poster).map((m) => m.poster),
    PROPERTY_GALLERY_IMAGES.map((m) => m.src),
  ];
  const slideSrcs = [];
  let hasMore = true;
  while (hasMore) {
    hasMore = false;
    for (const q of queues) {
      if (q.length > 0) {
        slideSrcs.push(q.shift());
        hasMore = true;
      }
    }
  }

  let slideCount = 0;
  for (const src of slideSrcs) {
    let mediaId = uploadedMediaBySrc.get(src);
    if (!mediaId) {
      const { data: found } = await supabase.from('media').select('id').ilike('storage_path', `%${path.basename(src)}`).maybeSingle();
      mediaId = found?.id;
    }
    if (mediaId) {
      await supabase.from('homepage_slides').upsert({
        media_id: mediaId,
        sort_order: slideCount,
        active: true,
      }, { onConflict: 'media_id' });
      slideCount++;
    }
  }

  console.log('=== Migration Summary ===');
  console.log(`Services: ${SERVICES.length}`);
  console.log(`Projects: ${allProjects.length}`);
  console.log(`Media migrated: ${migratedMediaCount} (skipped: ${skippedMediaCount})`);
  console.log(`Homepage slides: ${slideCount}`);
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
