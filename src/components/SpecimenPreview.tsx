"use client";

import dynamic from "next/dynamic";
import React, { Component, memo, type ComponentType, type ReactNode } from "react";
import {
  SPECIMEN_REGISTRY,
  isRegisteredSlug,
  type Specimen,
  type SpecimenComponentProps,
  type SpecimenVisualId,
} from "@/data/specimens";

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
  { slug: string; children: ReactNode },
  { hasError: boolean; retryKey: number }
> {
  state = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { slug: string }) {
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
            onClick={() => this.setState((s) => ({ hasError: false, retryKey: s.retryKey + 1 }))}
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

/**
 * One `next/dynamic` wrapper per registry entry. The import lives in
 * `registry.ts`, so each specimen still lands in its own chunk and this file
 * never needs editing when a specimen is added or removed.
 */
const SPECIMEN_COMPONENTS = Object.fromEntries(
  (Object.keys(SPECIMEN_REGISTRY) as SpecimenVisualId[]).map((slug) => [
    slug,
    dynamic(SPECIMEN_REGISTRY[slug].component, {
      ssr: false,
      loading: SpecimenStageFallback,
    }),
  ])
) as Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>>;

export const SpecimenPreview = memo(function SpecimenPreview({
  specimen,
  playing,
  interactive = true,
}: {
  specimen: Specimen;
  playing: boolean;
  interactive?: boolean;
}) {
  if (!isRegisteredSlug(specimen.slug)) return null;
  const DynamicSpecimen = SPECIMEN_COMPONENTS[specimen.slug];
  return (
    <SpecimenErrorBoundary slug={specimen.slug}>
      <DynamicSpecimen playing={playing} interactive={interactive} />
    </SpecimenErrorBoundary>
  );
});
