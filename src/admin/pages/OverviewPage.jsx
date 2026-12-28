import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, Image as ImageIcon, Video, FileText, ArrowRight } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export default function OverviewPage() {
  const [stats, setStats] = useState({
    projectsByCategory: {},
    totalProjects: 0,
    draftProjects: 0,
    images: 0,
    videos: 0,
    logs: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!supabase) {
        setLoading(false);
        return;
      }
      const [projRes, mediaRes, logsRes] = await Promise.all([
        supabase.from('projects').select('id, category, status, deleted_at'),
        supabase.from('media').select('id, type, status'),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(8),
      ]);

      const projects = (projRes.data || []).filter((p) => !p.deleted_at);
      const byCat = {};
      let drafts = 0;
      for (const p of projects) {
        byCat[p.category] = (byCat[p.category] || 0) + 1;
        if (p.status === 'draft') drafts++;
      }

      const media = mediaRes.data || [];
      const images = media.filter((m) => m.type === 'image').length;
      const videos = media.filter((m) => m.type === 'video').length;

      setStats({
        projectsByCategory: byCat,
        totalProjects: projects.length,
        draftProjects: drafts,
        images,
        videos,
        logs: logsRes.data || [],
      });
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.25rem' }}>Dashboard Overview</h1>
        <p style={{ color: '#64748B', margin: 0, fontSize: '0.92rem' }}>
          Manage projects, photos, videos, services, homepage slides, and website information.
        </p>
      </div>

      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Active Projects</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#324763' }}>
              {loading ? '—' : stats.totalProjects}
            </div>
          </div>
          <FolderKanban size={28} color="#E87A00" />
        </div>

        <div className="admin-stat-card">
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Draft Projects</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#324763' }}>
              {loading ? '—' : stats.draftProjects}
            </div>
          </div>
          <FileText size={28} color="#5F7894" />
        </div>

        <div className="admin-stat-card">
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Total Images</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#324763' }}>
              {loading ? '—' : stats.images}
            </div>
          </div>
          <ImageIcon size={28} color="#E87A00" />
        </div>

        <div className="admin-stat-card">
          <div>
            <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Total Videos</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#324763' }}>
              {loading ? '—' : stats.videos}
            </div>
          </div>
          <Video size={28} color="#324763" />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
        <div className="admin-card">
          <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 1rem' }}>Projects by Category</h2>
          {['Electrical Installation', 'Solar Energy', 'CCTV & Security Systems', 'Property Management'].map((cat) => (
            <div
              key={cat}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.6rem 0',
                borderBottom: '1px solid #F1F5F9',
                fontSize: '0.9rem',
              }}
            >
              <span>{cat}</span>
              <strong style={{ color: '#324763' }}>{stats.projectsByCategory[cat] || 0}</strong>
            </div>
          ))}
          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link to="/admin/projects" className="admin-btn admin-btn-primary admin-btn-sm">
              Manage Projects <ArrowRight size={14} />
            </Link>
            <Link to="/admin/images" className="admin-btn admin-btn-outline admin-btn-sm">
              Upload Images
            </Link>
            <Link to="/admin/homepage" className="admin-btn admin-btn-outline admin-btn-sm">
              Edit Homepage
            </Link>
          </div>
        </div>

        <div className="admin-card">
          <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 1rem' }}>Recent Activity</h2>
          {stats.logs.length === 0 ? (
            <p style={{ color: '#64748B', fontSize: '0.88rem' }}>No recent admin activity recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {stats.logs.map((log) => (
                <div key={log.id} style={{ fontSize: '0.84rem', borderBottom: '1px solid #F1F5F9', paddingBottom: '0.5rem' }}>
                  <div style={{ fontWeight: 600, color: '#324763' }}>
                    {log.action.replace(/_/g, ' ')} ({log.entity_type})
                  </div>
                  <div style={{ color: '#64748B', fontSize: '0.78rem' }}>
                    {log.admin_email} · {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
