import { createClient } from '@supabase/supabase-js';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const VIDEO_EXTS = new Set(['mp4', 'webm']);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

/**
 * Server-side media upload validation endpoint.
 * Checks admin JWT, file extension, MIME type, magic bytes signature, and size limits.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({ error: 'Server validation not configured' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } = await adminClient.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    const { data: adminRow } = await adminClient
      .from('admin_users')
      .select('id, is_active')
      .or(`user_id.eq.${userData.user.id},email.ilike.${userData.user.email}`)
      .eq('is_active', true)
      .maybeSingle();

    if (!adminRow) {
      return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }

    const { filename, mimeType, sizeBytes, headerHex } = req.body || {};
    if (!filename || !mimeType || typeof sizeBytes !== 'number') {
      return res.status(400).json({ error: 'Missing file metadata' });
    }

    const ext = String(filename).split('.').pop()?.toLowerCase() || '';
    const isImage = IMAGE_MIMES.has(mimeType) && IMAGE_EXTS.has(ext);
    const isVideo = VIDEO_MIMES.has(mimeType) && VIDEO_EXTS.has(ext);

    if (!isImage && !isVideo) {
      return res.status(400).json({
        error: 'Unsupported file type. Allowed: JPG, JPEG, PNG, WebP (images) and MP4, WebM (videos).',
      });
    }

    if (isImage && sizeBytes > MAX_IMAGE_BYTES) {
      return res.status(400).json({ error: 'Image exceeds 10 MB maximum size limit.' });
    }

    if (isVideo && sizeBytes > MAX_VIDEO_BYTES) {
      return res.status(400).json({ error: 'Video exceeds 50 MB maximum size limit.' });
    }

    // Verify magic bytes if provided
    if (headerHex && typeof headerHex === 'string') {
      const hex = headerHex.toLowerCase();
      const validMagic =
        (mimeType === 'image/jpeg' && hex.startsWith('ffd8ff')) ||
        (mimeType === 'image/png' && hex.startsWith('89504e47')) ||
        (mimeType === 'image/webp' && hex.startsWith('52494646')) ||
        (mimeType === 'video/mp4' && hex.includes('66747970')) ||
        (mimeType === 'video/webm' && hex.startsWith('1a45dfa3'));

      if (!validMagic) {
        return res.status(400).json({
          error: 'File contents do not match the declared file type (spoofed or corrupted file).',
        });
      }
    }

    return res.status(200).json({ valid: true, kind: isImage ? 'image' : 'video' });
  } catch (err) {
    console.error('Media validation error:', err);
    return res.status(500).json({ error: 'Validation failed' });
  }
}
