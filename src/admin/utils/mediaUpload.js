import { supabase } from '../../lib/supabase';
import { clearCmsCache } from '../../services/cmsData';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export async function logAdminAction(action, entityType, entityId = null, details = {}) {
  if (!supabase) return;
  try {
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from('audit_logs').insert({
      admin_user_id: userData?.user?.id || null,
      admin_email: userData?.user?.email || 'unknown',
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      details,
    });
  } catch {
    // Non-blocking audit log
  }
}

async function readHeaderHex(file, length = 16) {
  const slice = file.slice(0, length);
  const buf = await slice.arrayBuffer();
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Resizes large images to max 1920px width/height and converts to WebP (strips EXIF metadata).
 */
async function optimizeImageFile(file) {
  if (!IMAGE_TYPES.includes(file.type)) return { file, width: null, height: null };

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const origW = img.naturalWidth;
      const origH = img.naturalHeight;
      const maxDim = 1920;
      let targetW = origW;
      let targetH = origH;

      if (origW > maxDim || origH > maxDim) {
        const ratio = Math.min(maxDim / origW, maxDim / origH);
        targetW = Math.round(origW * ratio);
        targetH = Math.round(origH * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(objectUrl);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({ file, width: origW, height: origH });
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '');
          const optimized = new File([blob], `${baseName}.webp`, { type: 'image/webp' });
          resolve({ file: optimized, width: targetW, height: targetH });
        },
        'image/webp',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, width: null, height: null });
    };
    img.src = objectUrl;
  });
}

export async function validateAndUploadMedia({
  file,
  categorySlug = 'general',
  projectId = null,
  serviceId = null,
  title = '',
  description = '',
  altText = '',
  status = 'published',
  optimizeImage = true,
}) {
  if (!supabase) throw new Error('Supabase is not configured.');

  const isImg = IMAGE_TYPES.includes(file.type);
  const isVid = VIDEO_TYPES.includes(file.type);
  if (!isImg && !isVid) {
    throw new Error('Unsupported file type. Allowed: JPG, JPEG, PNG, WebP, MP4, WebM.');
  }

  if (isImg && file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image "${file.name}" exceeds the 10 MB limit.`);
  }
  if (isVid && file.size > MAX_VIDEO_BYTES) {
    throw new Error(`Video "${file.name}" exceeds the 50 MB limit.`);
  }

  const headerHex = await readHeaderHex(file, 16);

  // Server-side validation if /api/admin/validate-media is available
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (token) {
    try {
      const valResp = await fetch('/api/admin/validate-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          headerHex,
        }),
      });
      if (valResp.status === 400 || valResp.status === 403 || valResp.status === 401) {
        const errBody = await valResp.json().catch(() => ({}));
        throw new Error(errBody.error || 'Server rejected file upload.');
      }
    } catch (err) {
      if (err.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  let uploadFile = file;
  let width = null;
  let height = null;
  if (isImg && optimizeImage) {
    const opt = await optimizeImageFile(file);
    uploadFile = opt.file;
    width = opt.width;
    height = opt.height;
  }

  const safeName = sanitizeSlug(uploadFile.name) || 'media-file';
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const folder = categorySlug || 'general';
  const storagePath = `${folder}/${uniquePrefix}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from('site-media')
    .upload(storagePath, uploadFile, {
      cacheControl: '31536000',
      contentType: uploadFile.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Storage upload failed.');
  }

  const { data: urlData } = supabase.storage.from('site-media').getPublicUrl(storagePath);
  const publicUrl = urlData.publicUrl;

  const { data: mediaRow, error: dbError } = await supabase
    .from('media')
    .insert({
      type: isImg ? 'image' : 'video',
      storage_path: storagePath,
      public_url: publicUrl,
      title: title || file.name,
      description: description || null,
      alt_text: altText || title || `FLOWNERGY ${folder} media`,
      filename: uploadFile.name,
      width,
      height,
      size_bytes: uploadFile.size,
      mime_type: uploadFile.type,
      category_slug: folder,
      project_id: projectId || null,
      service_id: serviceId || null,
      status,
    })
    .select('*')
    .single();

  if (dbError) {
    await supabase.storage.from('site-media').remove([storagePath]);
    throw new Error(dbError.message || 'Failed to save media record.');
  }

  clearCmsCache();
  await logAdminAction('upload_media', 'media', mediaRow.id, {
    filename: uploadFile.name,
    categorySlug: folder,
    type: mediaRow.type,
  });

  return mediaRow;
}
