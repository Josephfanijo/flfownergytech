import { createClient } from '@supabase/supabase-js';

/**
 * Server-side admin verification endpoint for Vercel Serverless Functions.
 * Uses SUPABASE_SERVICE_ROLE_KEY strictly on the server to verify JWT + admin_users membership.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({
      error: 'Server verification is not configured',
      isAdmin: false,
    });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Missing authorization token', isAdmin: false });
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } = await adminClient.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session', isAdmin: false });
    }

    const user = userData.user;
    const { data: adminRow, error: adminError } = await adminClient
      .from('admin_users')
      .select('id, email, role, is_active, user_id')
      .or(`user_id.eq.${user.id},email.ilike.${user.email}`)
      .eq('is_active', true)
      .maybeSingle();

    if (adminError || !adminRow) {
      return res.status(403).json({ error: 'User is not an authorized admin', isAdmin: false });
    }

    // Link user_id on first verified login if not yet linked
    if (!adminRow.user_id) {
      await adminClient
        .from('admin_users')
        .update({ user_id: user.id })
        .eq('id', adminRow.id);
    }

    return res.status(200).json({
      isAdmin: true,
      email: adminRow.email,
      role: adminRow.role,
    });
  } catch (err) {
    console.error('Admin verify error:', err);
    return res.status(500).json({ error: 'Verification failed', isAdmin: false });
  }
}
