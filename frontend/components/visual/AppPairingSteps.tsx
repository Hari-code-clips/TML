"use client";

/**
 * AppPairingSteps — QR code placeholder + iRA pairing instructions.
 * visual_hint: "app_pairing_steps"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function AppPairingSteps({ data }: Props) {
  const pairingLink = data.pairing_link as string | null;
  const qrUrl = data.qr_url as string | null;
  const vin = data.vin as string | null;
  const instructions = (data.instructions as string[]) ?? [];
  const expiresMin = data.expires_in_minutes as number | null;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">iRA Connected App Pairing</p>

      <div className="flex gap-4 items-start">
        {/* QR Code */}
        <div className="flex-shrink-0 w-24 h-24 bg-surface-container-lowest border-2 border-primary/30 rounded-xl overflow-hidden flex items-center justify-center">
          {qrUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrUrl} alt="Pairing QR Code" className="w-full h-full object-cover" />
          ) : (
            <div className="text-center p-2">
              <p className="text-[10px] text-on-surface-variant font-mono">QR</p>
              <p className="text-[10px] text-on-surface-variant">Code</p>
            </div>
          )}
        </div>

        {/* VIN + expiry */}
        <div className="space-y-1">
          {vin && (
            <p className="text-body-sm text-on-surface">
              VIN: <span className="font-mono text-primary">{vin}</span>
            </p>
          )}
          {expiresMin && (
            <p className="text-[11px] text-amber-600 font-semibold">
              Expires in {expiresMin} minutes
            </p>
          )}
          {pairingLink && (
            <a
              href={pairingLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-primary underline block truncate max-w-[160px]"
            >
              Open pairing link
            </a>
          )}
        </div>
      </div>

      {/* Instructions */}
      {instructions.length > 0 && (
        <div className="bg-surface-container rounded-xl p-3 space-y-1">
          {instructions.map((step, i) => (
            <p key={i} className="text-body-sm text-on-surface leading-relaxed">
              {step}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
