import { useEffect, useRef, useState } from "react";

export function BenchmarkCamera({ save, busy }: { save: (photo: Blob) => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
    let stopped = false,
      stream: MediaStream | undefined;
    const release = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (stopped || !video.current) return release();
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        release();
        if (!stopped) setError("Camera unavailable. Allow camera access or choose a photo.");
      }
    }
    void start();
    return () => {
      stopped = true;
      release();
    };
  }, [attempt, preview]);
  const frame = (source: CanvasImageSource, width: number, height: number, whole = false) => {
    if (!width || !height) return setError("Wait for the camera image.");
    const w = Math.min(width, (height * 63) / 88),
      h = (w * 88) / 63;
    const canvas = document.createElement("canvas");
    canvas.width = 504;
    canvas.height = 704;
    const ctx = canvas.getContext("2d")!;
    if (whole) ctx.drawImage(source, 0, 0, 504, 704);
    else ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, 504, 704);
    canvas.toBlob((blob) => {
      if (blob) setPreview({ blob, url: URL.createObjectURL(blob) });
      else setError("Could not capture the photo.");
    }, "image/png");
  };
  return (
    <div>
      {preview ? (
        <>
          <img className="bm-camera" src={preview.url} alt="Check the four card edges and printing" />
          <button className="btn" disabled={busy} onClick={() => save(preview.blob)}>
            Keep photo
          </button>{" "}
          <button className="btn" disabled={busy} onClick={() => setPreview(undefined)}>
            Retake
          </button>
        </>
      ) : (
        <>
          <p>Fill the frame with the upright card. Keep all four edges visible.</p>
          <video className="bm-camera" muted playsInline ref={video} />
          <button
            className="btn"
            onClick={() => {
              const v = video.current!;
              frame(v, v.videoWidth, v.videoHeight);
            }}
          >
            Capture
          </button>
          {error && (
            <p role="alert">
              {error}{" "}
              <button
                className="btn"
                onClick={() => {
                  setError("");
                  retry(attempt + 1);
                }}
              >
                Retry
              </button>
            </p>
          )}
          <label>
            {" "}
            Or choose an upright, tightly cropped photo
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  const bitmap = await createImageBitmap(file);
                  frame(bitmap, bitmap.width, bitmap.height, true);
                  bitmap.close();
                } catch {
                  setError("Choose a readable PNG or JPEG.");
                }
              }}
            />
          </label>
        </>
      )}
    </div>
  );
}
