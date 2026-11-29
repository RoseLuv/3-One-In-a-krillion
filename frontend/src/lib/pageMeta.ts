// Per-page title, description and social preview tags.
//
// Everything is written into <head> by the client, so link previews depend on the
// crawler running JavaScript. Titles and descriptions are still worth setting:
// they are what the browser tab, bookmarks and search results show, and that part
// works without any JavaScript-capable crawler.

import { useEffect } from "react";

export interface PageMeta {
  title: string;
  description?: string;
  /** Absolute address of this page, for the canonical link. */
  url?: string;
  /** Absolute address of a preview image. */
  image?: string;
  /** Structured data describing the page, serialised into a JSON-LD block. */
  jsonLd?: Record<string, unknown>;
  /** "website" for list pages, "article" for detail pages. */
  type?: "website" | "article";
  noIndex?: boolean;
}

export const SITE_NAME = "Events";

function setTag(selector: string, create: () => HTMLElement, content: string) {
  let element = document.head.querySelector<HTMLElement>(selector);
  if (!element) {
    element = create();
    document.head.append(element);
  }
  element.setAttribute("content", content);
}

function meta(name: string, content: string) {
  setTag(`meta[name="${name}"]`, () => {
    const element = document.createElement("meta");
    element.setAttribute("name", name);
    return element;
  }, content);
}

function property(name: string, content: string) {
  setTag(`meta[property="${name}"]`, () => {
    const element = document.createElement("meta");
    element.setAttribute("property", name);
    return element;
  }, content);
}

/**
 * Apply `meta` while the calling component is mounted, and put the defaults back
 * when it unmounts so a stale event title never sticks to the next page.
 */
export function usePageMeta({ title, description, url, image, jsonLd, type, noIndex }: PageMeta) {
  const documentTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const canonical = url ?? (typeof window === "undefined" ? undefined : window.location.href);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = documentTitle;
    if (description) {
      meta("description", description);
      property("og:description", description);
    }
    property("og:title", documentTitle);
    property("og:type", type ?? "website");
    property("og:site_name", SITE_NAME);
    if (canonical) property("og:url", canonical);
    if (image) property("og:image", image);
    meta("twitter:card", image ? "summary_large_image" : "summary");
    meta("twitter:title", documentTitle);
    if (description) meta("twitter:description", description);
    if (image) meta("twitter:image", image);
    meta("robots", noIndex ? "noindex" : "index,follow");

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.append(link);
    }
    if (canonical) link.href = canonical;

    let script: HTMLScriptElement | null = null;
    if (jsonLd) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.textContent = JSON.stringify(jsonLd);
      document.head.append(script);
    }

    return () => {
      document.title = previousTitle;
      script?.remove();
    };
  }, [documentTitle, description, canonical, image, jsonLd, type, noIndex]);
}

/**
 * The address participants reach this site at. Usually the page's own origin, but a
 * public address (VITE_PUBLIC_URL, e.g. a tunnel) wins, so QR codes and shared links
 * made on the organiser's laptop at localhost still open on phones.
 */
export function publicOrigin(): string {
  const configured = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.trim();
  return configured ? configured.replace(/\/+$/, "") : window.location.origin;
}

export function siteUrl(path: string): string {
  return new URL(path, publicOrigin()).href;
}

/** An absolute event address without the favorites token that may be in the URL. */
export function eventUrl(slug: string): string {
  return siteUrl(`/e/${encodeURIComponent(slug)}`);
}
