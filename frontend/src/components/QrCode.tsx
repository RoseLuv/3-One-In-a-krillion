import { useEffect, useId, useRef, useState } from "react";
import { QrIcon } from "./icons";
import { useI18n } from "../lib/i18n";

/** The endpoint renders the SVG, so no QR library ships to the browser. */
export function qrUrl(data: string, scale = 6): string {
  return `/api/qr.svg?data=${encodeURIComponent(data)}&scale=${scale}`;
}

function CopyLink({ url }: { url: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn-secondary flex-1"
      onClick={() => {
        void (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {copied ? t("common.copied") : t("common.copyLink")}
    </button>
  );
}

/** The code itself, plus the two things people do with one. */
export function QrCode({ url, name }: { url: string; name: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <img
        src={qrUrl(url, 8)}
        alt=""
        width={240}
        height={240}
        className="mx-auto aspect-square w-full max-w-60 rounded-control border border-line bg-white"
      />
      <p className="text-center text-[13px] text-muted">{t("qr.hint", { name })}</p>
      <div className="flex gap-2">
        <CopyLink url={url} />
        <a href={qrUrl(url, 8)} download={`qr-${name}.svg`} className="btn-outline">
          {t("qr.download")}
        </a>
      </div>
    </div>
  );
}

/** A 44px trigger that opens the code in a dialog. */
export function QrCodeButton({
  url,
  name,
  variant = "on-plum",
}: {
  url: string;
  name: string;
  variant?: "on-plum" | "light";
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={t("qr.button")}
        title={t("qr.button")}
        onClick={() => setOpen(true)}
        className={`flex size-11 shrink-0 items-center justify-center rounded-full border ${
          variant === "on-plum"
            ? "border-plum-line hover:bg-plum-800"
            : "border-line bg-white text-ink shadow-soft hover:border-violet-line hover:shadow-lift"
        }`}
      >
        <QrIcon />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // Esc closes the element natively; this keeps our state in step with it.
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-panel border border-line bg-white p-5 text-ink backdrop:bg-plum-900/60"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="section-title">
              {t("qr.title")}
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-control px-2 text-sm font-semibold text-muted"
            >
              {t("common.close")}
            </button>
          </div>
          <QrCode url={url} name={name} />
        </div>
      </dialog>
    </>
  );
}
