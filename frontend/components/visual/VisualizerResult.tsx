"use client";

/**
 * VisualizerResult — 3-image grid with ProvenancePill on each image.
 * visual_hint: "visualizer_result"
 */

interface GeneratedImage {
  url: string;
  provenance?: string;
  stub?: boolean;
}

interface VisualizerResultData {
  images?: GeneratedImage[];
  model_id?: string;
  scene_hint?: string;
  job_id?: string;
}

interface Props {
  data: Record<string, unknown>;
}

function ProvenancePill({ text }: { text: string }) {
  return (
    <span className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] font-mono px-2 py-0.5 rounded-full backdrop-blur-sm">
      {text}
    </span>
  );
}

function StubBadge() {
  return (
    <span className="absolute top-2 right-2 bg-amber-500/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
      Preview
    </span>
  );
}

export default function VisualizerResult({ data }: Props) {
  const d = data as VisualizerResultData;
  const images = d.images ?? [];
  const modelId = (d.model_id ?? "").replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  if (!images.length) {
    return (
      <div className="p-4 rounded-xl bg-surface-container border border-outline-variant text-on-surface-variant text-body-sm">
        No images generated yet. Tap &ldquo;Generate&rdquo; to see your Tata visualized.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {modelId && (
        <p className="font-heading text-title-sm text-on-surface">
          Your Tata {modelId} — AI Concepts
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {images.map((img, idx) => (
          <div key={idx} className="relative rounded-xl overflow-hidden aspect-video bg-surface-container-lowest border border-outline-variant">
            {img.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={img.url}
                alt={`AI concept ${idx + 1} of Tata ${modelId}`}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            )}
            <ProvenancePill text={img.provenance ?? "Concept · AI-generated"} />
            {img.stub && <StubBadge />}
          </div>
        ))}
      </div>
      <p className="text-body-sm text-on-surface-variant">
        All images are AI-generated concepts for illustration purposes only.
        Final vehicle appearance may differ.
      </p>
    </div>
  );
}
