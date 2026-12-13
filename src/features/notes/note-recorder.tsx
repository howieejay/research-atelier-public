import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "requesting" | "recording" | "finishing";
type Recording = { stream?: MediaStream; recorder?: MediaRecorder };

const formats = [
  { type: "audio/webm", extension: "webm" },
  { type: "audio/mp4", extension: "m4a" },
  { type: "audio/ogg", extension: "ogg" }
];
const maxRecordingSize = 50 * 1024 * 1024;

function releaseMic(session?: Recording | null) {
  session?.stream?.getTracks().forEach((track) => track.stop());
}

export function NoteRecorder({
  disabled,
  onBusyChange,
  onRecorded
}: {
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onRecorded: (file: File) => void;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const session = useRef<Recording>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorKey, setErrorKey] = useState("");
  const [seconds, setSeconds] = useState(0);

  useEffect(() => () => {
    const active = session.current;
    session.current = null;
    releaseMic(active);
    onBusyChange(false);
  }, [onBusyChange]);

  useEffect(() => {
    if (phase !== "recording") return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const reset = () => {
    const active = session.current;
    session.current = null;
    releaseMic(active);
    setPhase("idle");
    onBusyChange(false);
  };

  const start = async () => {
    if (session.current) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorKey("quickNotes.media.microphoneUnavailable");
      return;
    }
    const active: Recording = {};
    session.current = active;
    setErrorKey("");
    setSeconds(0);
    setPhase("requesting");
    onBusyChange(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      active.stream = stream;
      if (session.current !== active) {
        releaseMic(active);
        return;
      }
      const format = formats.find(({ type }) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, format ? { mimeType: format.type } : undefined);
      active.recorder = recorder;
      const chunks: Blob[] = [];
      let bytes = 0;
      recorder.ondataavailable = ({ data }) => {
        if (session.current !== active || !data.size) return;
        bytes += data.size;
        if (bytes > maxRecordingSize) {
          setErrorKey("quickNotes.media.recordingTooLarge");
          reset();
          return;
        }
        chunks.push(data);
      };
      recorder.onerror = () => {
        if (session.current !== active) return;
        setErrorKey("quickNotes.media.recordingFailed");
        reset();
      };
      recorder.onstop = () => {
        if (session.current !== active) return;
        reset();
        if (!bytes) {
          setErrorKey("quickNotes.media.recordingFailed");
          return;
        }
        const type = (recorder.mimeType || chunks[0]?.type || format?.type || "audio/webm").split(";")[0]!;
        const extension = formats.find((item) => item.type === type)?.extension ?? "webm";
        const timestamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
        onRecorded(new File(chunks, `recording-${timestamp}.${extension}`, { type }));
      };
      recorder.start(1000);
      setPhase("recording");
    } catch (error) {
      if (session.current !== active) return;
      setErrorKey(error instanceof DOMException && error.name === "NotAllowedError"
        ? "quickNotes.media.microphoneDenied"
        : "quickNotes.media.recordingFailed");
      reset();
    }
  };

  const stop = () => {
    const active = session.current;
    if (!active?.recorder || active.recorder.state === "inactive") return;
    setPhase("finishing");
    active.recorder.stop();
    releaseMic(active);
  };

  const minutes = Math.floor(seconds / 60);
  const timer = `${minutes}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <>
      {phase === "requesting" ? (
        <Button type="button" variant="outline" className="min-h-11 sm:[@media(pointer:fine)]:min-h-9" onClick={reset}>
          {t("common:actions.cancel")}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 sm:[@media(pointer:fine)]:min-h-9"
          disabled={disabled || phase === "finishing"}
          icon={phase === "recording" ? <Square className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          onClick={phase === "recording" ? stop : () => void start()}
        >
          {t(phase === "recording" ? "quickNotes.media.stop" : "quickNotes.media.record")}
        </Button>
      )}
      {phase !== "idle" && (
        <span className="text-[13px] text-secondary" role="status">
          {t(phase === "recording" ? "quickNotes.media.recording" :
            phase === "requesting" ? "quickNotes.media.requesting" : "quickNotes.media.finishing")}
          {phase === "recording" && <span className="ml-2 tabular-nums" aria-hidden="true">{timer}</span>}
        </span>
      )}
      {errorKey && <p className="basis-full text-[13px] text-danger" role="alert">{t(errorKey)}</p>}
    </>
  );
}
