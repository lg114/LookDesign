"use client";

import React, {
  Component,
  Suspense,
  lazy,
  memo,
  useCallback,
  useSyncExternalStore,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import {
  SPECIMEN_REGISTRY,
  isRegisteredSlug,
  type Specimen,
  type SpecimenComponentProps,
  type SpecimenVisualId,
} from "@/data/specimens";

const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** Lazily instantiated per-slug React.lazy cache (avoids creating 65 loaders at module boot). */
const lazySpecimenCache = new Map<
  SpecimenVisualId,
  LazyExoticComponent<ComponentType<SpecimenComponentProps>>
>();

function getLazySpecimen(slug: SpecimenVisualId) {
  let cached = lazySpecimenCache.get(slug);
  if (!cached) {
    cached = lazy(() =>
      SPECIMEN_REGISTRY[slug].component().then((Demo) => ({ default: Demo }))
    );
    lazySpecimenCache.set(slug, cached);
  }
  return cached;
}

function SpecimenStageFallback() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex h-full w-full items-center justify-center"
    >
      <div className="specimen-stage-fallback flex items-center gap-[5px]">
        <span className="specimen-stage-dot h-[5px] w-[5px] rounded-full bg-ink-muted/45" />
        <span
          className="specimen-stage-dot h-[5px] w-[5px] rounded-full bg-ink-muted/45"
          style={{ animationDelay: "160ms" }}
        />
        <span
          className="specimen-stage-dot h-[5px] w-[5px] rounded-full bg-ink-muted/45"
          style={{ animationDelay: "320ms" }}
        />
      </div>
    </div>
  );
}

/** Isolates dynamic chunk load / runtime errors per card so one failure never takes down the gallery. */
class SpecimenErrorBoundary extends Component<
  { slug: SpecimenVisualId; onRetry: (slug: SpecimenVisualId) => void; children: ReactNode },
  { hasError: boolean; retryKey: number }
> {
  state = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { slug: SpecimenVisualId }) {
    if (prevProps.slug !== this.props.slug && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center select-none">
          <span className="text-[12px] text-ink-muted">Preview unavailable</span>
          <button
            type="button"
            onClick={() => {
              this.props.onRetry(this.props.slug);
              this.setState((s) => ({ hasError: false, retryKey: s.retryKey + 1 }));
            }}
            className="cursor-pointer rounded-full bg-control px-3 py-1 text-[11px] font-medium text-ink-secondary transition-colors duration-150 hover:bg-control-hover hover:text-ink"
          >
            Retry
          </button>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

export const SpecimenPreview = memo(function SpecimenPreview({
  specimen,
  playing,
  interactive = true,
}: {
  specimen: Specimen;
  playing: boolean;
  interactive?: boolean;
}) {
  const isClient = useSyncExternalStore(noopSubscribe, getClientSnapshot, getServerSnapshot);
  const handleRetry = useCallback((slug: SpecimenVisualId) => {
    lazySpecimenCache.delete(slug);
  }, []);

  if (!isRegisteredSlug(specimen.slug)) return null;
  if (!isClient) return <SpecimenStageFallback />;

  const LazySpecimen = getLazySpecimen(specimen.slug);
  return (
    <SpecimenErrorBoundary slug={specimen.slug} onRetry={handleRetry}>
      <Suspense fallback={<SpecimenStageFallback />}>
        <LazySpecimen playing={playing} interactive={interactive} />
      </Suspense>
    </SpecimenErrorBoundary>
  );
});
