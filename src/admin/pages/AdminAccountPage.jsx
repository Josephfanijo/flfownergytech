import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAdminAuth } from '../AdminAuthContext';
import { logAdminAction } from '../utils/mediaUpload';

export default function AdminAccountPage() {
  const { updatePassword } = useAdminAuth();
  const [admins, setAdmins] = useState([]);
  const [logs, setLogs] = useState([]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    async function load() {
      if (!supabase) return;
      const [admRes, logRes] = await Promise.all([
        supabase.from('admin_users').select('id, email, role, is_active, created_at').order('created_at'),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(25),
      ]);
      setAdmins(admRes.data || []);
      setLogs(logRes.data || []);
    }
    load();
  }, []);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'Password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setSaving(true);
    const { error } = await updatePassword(newPassword);
    setSaving(false);
    if (error) {
      setFeedback({ type: 'error', text: error });
      return;
    }
    await logAdminAction('change_password', 'admin_users');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback({ type: 'success', text: 'Password updated successfully.' });
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>Admin Settings</h1>
        <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
          Manage your password, view authorized administrators, and inspect recent activity logs.
        </p>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
        <div className="admin-card">
          <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 1rem' }}>Change Your Password</h2>
          <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label className="admin-label">New Password</label>
              <input type="password" required className="admin-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div>
              <label className="admin-label">Confirm New Password</label>
              <input type="password" required className="admin-input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
            <button type="submit" disabled={saving} className="admin-btn admin-btn-primary">
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        <div className="admin-card">
          <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 0.6rem' }}>Authorized Administrators</h2>
          <p className="admin-hint" style={{ marginTop: 0, marginBottom: '0.85rem' }}>
            To add or remove admins, update the <code>admin_users</code> table and Auth Users in your Supabase Dashboard.
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 600 }}>{a.email}</td>
                    <td>{a.role}</td>
                    <td>
                      <span className={`admin-badge ${a.is_active ? 'admin-badge-published' : 'admin-badge-archived'}`}>
                        {a.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="admin-card">
        <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 1rem' }}>Recent Activity Log</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString()}</td>
                  <td>{l.admin_email}</td>
                  <td style={{ fontWeight: 600 }}>{l.action}</td>
                  <td>{l.entity_type} {l.entity_id ? `(${l.entity_id})` : ''}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: '#64748B' }}>No activity logged yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
