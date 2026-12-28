import { useState, useEffect } from 'react';
import {
  fetchSiteSettings,
  fetchServices,
  fetchProjects,
  fetchFeaturedProjects,
  fetchAllGalleries,
  fetchHomepageSlides,
  getFallbackSiteSettings,
  buildFallbackSlides,
} from '../services/cmsData';
import { SERVICES, PROJECTS_DATA } from '../data/companyData';
import { ELECTRICAL_GALLERY_MEDIA } from '../data/electricalGalleryData';
import { SOLAR_GALLERY_IMAGES } from '../data/solarGalleryData';
import { CCTV_GALLERY_MEDIA } from '../data/cctvGalleryData';
import { PROPERTY_GALLERY_IMAGES } from '../data/propertyGalleryData';

export function useSiteSettings() {
  const [settings, setSettings] = useState(() => getFallbackSiteSettings());
  useEffect(() => {
    let active = true;
    fetchSiteSettings().then((res) => {
      if (active && res) setSettings(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return settings;
}

export function useServices() {
  const [services, setServices] = useState(SERVICES);
  useEffect(() => {
    let active = true;
    fetchServices().then((res) => {
      if (active && res?.length) setServices(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return services;
}

export function useProjects() {
  const [projects, setProjects] = useState(PROJECTS_DATA);
  useEffect(() => {
    let active = true;
    fetchProjects().then((res) => {
      if (active && res?.length) setProjects(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return projects;
}

export function useFeaturedProjects() {
  const [projects, setProjects] = useState(() => PROJECTS_DATA.slice(0, 3));
  useEffect(() => {
    let active = true;
    fetchFeaturedProjects().then((res) => {
      if (active && res?.length) setProjects(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return projects;
}

export function useGalleries() {
  const [galleries, setGalleries] = useState({
    'electrical-installation': ELECTRICAL_GALLERY_MEDIA,
    'solar-energy': SOLAR_GALLERY_IMAGES,
    'cctv-security': CCTV_GALLERY_MEDIA,
    'property-management': PROPERTY_GALLERY_IMAGES,
  });
  useEffect(() => {
    let active = true;
    fetchAllGalleries().then((res) => {
      if (active && res) setGalleries(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return galleries;
}

export function useHomepageSlides() {
  const [slides, setSlides] = useState(() => buildFallbackSlides());
  useEffect(() => {
    let active = true;
    fetchHomepageSlides().then((res) => {
      if (active && res?.length) setSlides(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return slides;
}
