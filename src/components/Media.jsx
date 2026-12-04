import { useEffect, useRef, useState } from 'react';
const assetUrl = (src) =>
  src?.startsWith('/assets/') ? import.meta.env.BASE_URL + src.slice(1) : src;
export const isVideo = (media) =>
  media?.type === 'video' ||
  /\.mp4(?:[?#]|$)/i.test(media?.src || media?.url || '');
export function preloadMedia(items) {
  for (const item of items) {
    const src = isVideo(item) ? item.poster : item.src || item.url;
    if (src) {
      const image = new Image();
      image.src = assetUrl(src);
      image.decode?.().catch(() => {});
    }
  }
}
export default function Media({
  media,
  src,
  alt = '',
  className = '',
  active = true,
  priority = false,
  showControl = true,
  ...props
}) {
  const ref = useRef(null),
    [near, setNear] = useState(priority),
    [visible, setVisible] = useState(priority),
    [ready, setReady] = useState(false),
    [paused, setPaused] = useState(false);
  const value = media || { src },
    source = assetUrl(value.src || value.url),
    video = isVideo(value);
  useEffect(() => {
    setReady(false);
    setPaused(
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        false,
    );
  }, [source]);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!globalThis.IntersectionObserver) {
      setNear(true);
      setVisible(true);
      return;
    }
    const warm = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: '900px' },
    );
    const view = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.1 },
    );
    warm.observe(node);
    view.observe(node);
    return () => {
      warm.disconnect();
      view.disconnect();
    };
  }, [source]);
  useEffect(() => {
    const node = ref.current;
    if (!video || !node) return;
    const update = () => {
      if (active && visible && !paused && !document.hidden) {
        node.muted = true;
        node.play().catch(() => {});
      } else node.pause();
    };
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [active, visible, near, video, source, paused]);
  if (!video)
    return (
      <img
        ref={ref}
        src={source}
        alt={alt || value.alt || value.caption || ''}
        className={className}
        decoding="async"
        loading="eager"
        fetchPriority={priority ? 'high' : 'auto'}
        {...props}
      />
    );
  return (
    <span className={'seamless-media ' + className}>
      {value.poster && (
        <img
          className="media-poster"
          src={assetUrl(value.poster)}
          alt=""
          aria-hidden="true"
        />
      )}
      <video
        ref={ref}
        key={source}
        src={near ? source : undefined}
        poster={assetUrl(value.poster)}
        muted
        loop
        playsInline
        autoPlay={active && !paused}
        preload={near ? 'auto' : 'none'}
        aria-label={alt || value.alt || value.caption || 'Video Purissa'}
        className={ready ? 'media-ready' : ''}
        onLoadedData={() => setReady(true)}
        {...props}
      />
      {showControl && (
        <button
          type="button"
          className="media-motion"
          aria-label={paused ? 'Putar video' : 'Jeda video'}
          onClick={(e) => {
            e.stopPropagation();
            setPaused(!paused);
          }}
        >
          {paused ? 'Play' : 'Pause'}
        </button>
      )}
    </span>
  );
}
