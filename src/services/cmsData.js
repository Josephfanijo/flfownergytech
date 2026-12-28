import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  COMPANY_INFO,
  SERVICES,
  PROJECTS_DATA,
  SECTORS,
  WORK_PROCESS,
} from '../data/companyData';
import { ELECTRICAL_GALLERY_MEDIA } from '../data/electricalGalleryData';
import { SOLAR_GALLERY_IMAGES } from '../data/solarGalleryData';
import { CCTV_GALLERY_MEDIA } from '../data/cctvGalleryData';
import { PROPERTY_GALLERY_IMAGES } from '../data/propertyGalleryData';

const CACHE_TTL_MS = 30000; // 30 seconds freshness window
const cache = new Map();

export function clearCmsCache() {
  cache.clear();
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

export const DEFAULT_CCTV_VIDEO_PROJECT = {
  id: 'proj-cctv-4cam',
  title: 'Four-Camera HD IP CCTV Surveillance Deployment',
  service: 'CCTV & Security Systems',
  category: 'cctv-security',
  location: 'Residential Estate, Nigeria',
  description:
    'Live on-site engineering footage of FLOWNERGY technical personnel carrying out a 4-camera IP surveillance deployment, including conduit piping, tamper-resistant mounting, precision alignment, and mobile live-view setup.',
  image: '/images/projects/cctv-security/cctv-video-thumbnail.jpg',
  video: '/images/projects/cctv-security/cctv-field-installation-video.mp4',
  duration: '01:23',
  specs: [
    '4x High-Definition IP Cameras',
    'Conduit Piping & Weatherproof Enclosures',
    'Multi-Channel NVR Storage',
    'Mobile Smartphone Live View',
  ],
};

export function buildFallbackSlides() {
  const electrical = ELECTRICAL_GALLERY_MEDIA.filter(
    (m) => m.type === 'image' || (!m.type && typeof m.src === 'string' && !m.src.endsWith('.mp4'))
  ).map((m) => ({
    src: m.src,
    alt: m.alt || 'FLOWNERGY Electrical Installation Project',
    category: 'Electrical Installation',
  }));

  const solar = SOLAR_GALLERY_IMAGES.map((m) => ({
    src: m.src,
    alt: m.alt || 'FLOWNERGY Solar Energy Project',
    category: 'Solar Energy',
  }));

  const cctv = CCTV_GALLERY_MEDIA.filter((m) => m.poster || (m.type === 'image' && m.src)).map((m) => ({
    src: m.poster || m.src,
    alt: m.alt || 'FLOWNERGY CCTV & Security Systems Project',
    category: 'CCTV & Security Systems',
  }));

  const property = PROPERTY_GALLERY_IMAGES.map((m) => ({
    src: m.src,
    alt: m.alt || 'FLOWNERGY Property Management Project',
    category: 'Property Management',
  }));

  const queues = [[...electrical], [...solar], [...cctv], [...property]];
  const interleaved = [];
  let hasMore = true;
  while (hasMore) {
    hasMore = false;
    for (const q of queues) {
      if (q.length > 0) {
        interleaved.push(q.shift());
        hasMore = true;
      }
    }
  }

  const seen = new Set();
  const unique = [];
  for (const item of interleaved) {
    if (!seen.has(item.src)) {
      seen.add(item.src);
      unique.push(item);
    }
  }
  return unique;
}

export function getFallbackSiteSettings() {
  return {
    ...COMPANY_INFO,
    businessPhone: '08164223272',
    contactHours: 'Monday – Friday: 9:00 AM – 4:00 PM',
    projectEnquiryInfo:
      'Submit your project details for an itemized engineering quotation and technical assessment.',
    sectors: SECTORS,
    workProcess: WORK_PROCESS,
  };
}

export async function fetchSiteSettings() {
  const cached = getCached('site_settings');
  if (cached) return cached;

  const fallback = getFallbackSiteSettings();
  if (!isSupabaseConfigured || !supabase) return fallback;

  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('*')
      .eq('key', 'main')
      .maybeSingle();

    if (error || !data) return fallback;

    const mapped = {
      ...fallback,
      name: data.company_name || fallback.name,
      shortName: data.short_name || fallback.shortName,
      domain: data.domain || fallback.domain,
      tagline: data.tagline || fallback.tagline,
      description: data.company_description || fallback.description,
      email: data.business_email || fallback.email,
      phone: data.business_phone || fallback.phone,
      businessPhone: data.business_phone || fallback.businessPhone,
      whatsappNumber: data.whatsapp_number || fallback.whatsappNumber,
      address: data.address || fallback.address,
      operatingHours: data.operating_hours || fallback.operatingHours,
      contactHours: data.operating_hours || fallback.contactHours,
      projectEnquiryInfo: data.project_enquiry_info || fallback.projectEnquiryInfo,
      mission: data.mission || fallback.mission,
      vision: data.vision || fallback.vision,
      coreValues: Array.isArray(data.core_values) && data.core_values.length > 0 ? data.core_values : fallback.coreValues,
      sectors: Array.isArray(data.sectors) && data.sectors.length > 0 ? data.sectors : fallback.sectors,
      workProcess: Array.isArray(data.work_process) && data.work_process.length > 0 ? data.work_process : fallback.workProcess,
    };
    setCached('site_settings', mapped);
    return mapped;
  } catch {
    return fallback;
  }
}

export async function fetchServices() {
  const cached = getCached('services');
  if (cached) return cached;

  if (!isSupabaseConfigured || !supabase) return SERVICES;

  try {
    const { data, error } = await supabase
      .from('services')
      .select('*, cover_media:media!services_cover_media_fkey(id, public_url, alt_text)')
      .eq('status', 'published')
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) return SERVICES;

    const mapped = data.map((row) => {
      const fb = SERVICES.find((s) => s.id === row.id) || {};
      return {
        ...fb,
        id: row.id,
        slug: row.slug,
        title: row.title,
        shortTitle: row.short_title,
        path: row.path,
        heroHeadline: row.hero_headline,
        badge: row.badge,
        description: row.description,
        image: row.cover_media?.public_url || row.cover_image_url || fb.image,
        offerings: Array.isArray(row.offerings) && row.offerings.length > 0 ? row.offerings : fb.offerings || [],
        process: Array.isArray(row.process) && row.process.length > 0 ? row.process : fb.process || [],
        faqs: Array.isArray(row.faqs) && row.faqs.length > 0 ? row.faqs : fb.faqs || [],
        supportingInfo: row.supporting_info || {},
      };
    });
    setCached('services', mapped);
    return mapped;
  } catch {
    return SERVICES;
  }
}

export async function fetchProjects() {
  const cached = getCached('projects');
  if (cached) return cached;

  if (!isSupabaseConfigured || !supabase) return PROJECTS_DATA;

  try {
    const { data, error } = await supabase
      .from('projects')
      .select(`
        *,
        cover_media:media!projects_cover_media_fkey(id, public_url, poster_url, alt_text, type),
        project_media:media!media_project_id_fkey(id, type, public_url, poster_url, alt_text, title, description, sort_order, status, metadata)
      `)
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) return PROJECTS_DATA;

    const mapped = data.map((row) => {
      const publishedMedia = (row.project_media || [])
        .filter((m) => m.status === 'published')
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      const firstVideo = publishedMedia.find((m) => m.type === 'video');
      return {
        id: row.legacy_id || row.id,
        dbId: row.id,
        slug: row.slug,
        title: row.title,
        service: row.category,
        category: row.category_slug,
        location: row.location,
        description: row.description,
        image:
          row.cover_media?.poster_url ||
          row.cover_media?.public_url ||
          firstVideo?.poster_url ||
          publishedMedia[0]?.public_url ||
          '/images/hero.jpg',
        video: firstVideo?.public_url || null,
        duration: firstVideo?.metadata?.duration || null,
        specs: Array.isArray(row.specifications) ? row.specifications : [],
        media: publishedMedia,
      };
    });

    setCached('projects', mapped);
    return mapped;
  } catch {
    return PROJECTS_DATA;
  }
}

export async function fetchFeaturedProjects() {
  const cached = getCached('featured_projects');
  if (cached) return cached;

  if (!isSupabaseConfigured || !supabase) return PROJECTS_DATA.slice(0, 3);

  try {
    const { data, error } = await supabase
      .from('featured_projects')
      .select(`
        sort_order,
        project:projects(
          *,
          cover_media:media!projects_cover_media_fkey(id, public_url, poster_url, alt_text, type)
        )
      `)
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) {
      const all = await fetchProjects();
      return all.slice(0, 3);
    }

    const mapped = data
      .map((item) => item.project)
      .filter((p) => p && p.status === 'published' && !p.deleted_at)
      .map((row) => ({
        id: row.legacy_id || row.id,
        dbId: row.id,
        title: row.title,
        service: row.category,
        category: row.category_slug,
        location: row.location,
        description: row.description,
        image: row.cover_media?.poster_url || row.cover_media?.public_url || '/images/hero.jpg',
        specs: Array.isArray(row.specifications) ? row.specifications : [],
      }));

    if (mapped.length === 0) return PROJECTS_DATA.slice(0, 3);
    setCached('featured_projects', mapped);
    return mapped;
  } catch {
    return PROJECTS_DATA.slice(0, 3);
  }
}

export async function fetchAllGalleries() {
  const cached = getCached('galleries');
  if (cached) return cached;

  const fallback = {
    'electrical-installation': ELECTRICAL_GALLERY_MEDIA,
    'solar-energy': SOLAR_GALLERY_IMAGES,
    'cctv-security': CCTV_GALLERY_MEDIA,
    'property-management': PROPERTY_GALLERY_IMAGES,
  };

  if (!isSupabaseConfigured || !supabase) return fallback;

  try {
    const { data, error } = await supabase
      .from('media')
      .select('*')
      .eq('status', 'published')
      .in('category_slug', [
        'electrical-installation',
        'solar-energy',
        'cctv-security',
        'property-management',
      ])
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) return fallback;

    const grouped = {
      'electrical-installation': [],
      'solar-energy': [],
      'cctv-security': [],
      'property-management': [],
    };

    for (const row of data) {
      const cat = row.category_slug;
      if (!grouped[cat]) continue;
      grouped[cat].push({
        id: row.legacy_id || row.id,
        dbId: row.id,
        type: row.type,
        src: row.public_url,
        poster: row.poster_url || undefined,
        filename: row.filename || undefined,
        alt: row.alt_text || row.title || 'FLOWNERGY Project Media',
        title: row.title || undefined,
        description: row.description || undefined,
        location: row.metadata?.location || undefined,
        specs: row.metadata?.specs || undefined,
        width: row.width || undefined,
        height: row.height || undefined,
      });
    }

    // Per-category fallback if a category has 0 items in DB
    for (const key of Object.keys(grouped)) {
      if (grouped[key].length === 0) {
        grouped[key] = fallback[key];
      }
    }

    setCached('galleries', grouped);
    return grouped;
  } catch {
    return fallback;
  }
}

export async function fetchHomepageSlides() {
  const cached = getCached('homepage_slides');
  if (cached) return cached;

  const fallback = buildFallbackSlides();
  if (!isSupabaseConfigured || !supabase) return fallback;

  try {
    const { data, error } = await supabase
      .from('homepage_slides')
      .select(`
        id,
        sort_order,
        active,
        media:media(id, type, public_url, poster_url, alt_text, category_slug, status)
      `)
      .eq('active', true)
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) return fallback;

    const seen = new Set();
    const mapped = [];
    for (const row of data) {
      const m = row.media;
      if (!m || m.status !== 'published') continue;
      const src = m.type === 'video' ? m.poster_url : m.public_url;
      if (!src || seen.has(src)) continue;
      seen.add(src);
      mapped.push({
        src,
        alt: m.alt_text || 'FLOWNERGY Engineering Project',
        category: m.category_slug || 'Project',
      });
    }

    if (mapped.length === 0) return fallback;
    setCached('homepage_slides', mapped);
    return mapped;
  } catch {
    return fallback;
  }
}
