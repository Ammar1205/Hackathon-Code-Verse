"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { extractLocalFaceDescriptor } from "@/lib/face-biometrics";

export interface FaceCaptureModalProps {
  open: boolean;
  onClose: () => void;
  mode: "ENROLL" | "KIOSK_VERIFY";
  employeeName?: string;
  onEnrollCaptured?: (vector: number[]) => Promise<void> | void;
  onKioskVerify?: (
    employeeCode: string,
    vector: number[]
  ) => Promise<{
    matched: boolean;
    actionTaken?: "CHECK_IN" | "CHECK_OUT" | "MARK_STATUS";
    employeeName?: string;
    status?: string;
    timestamp?: string;
    message?: string;
  }>;
  onFallbackManual?: () => void;
}

type CameraStatus =
  | "IDLE"
  | "STARTING"
  | "READY"
  | "PROCESSING"
  | "PERMISSION_DENIED"
  | "UNAVAILABLE"
  | "SUCCESS"
  | "FAILED";

export function FaceCaptureModal({
  open,
  onClose,
  mode,
  employeeName,
  onEnrollCaptured,
  onKioskVerify,
  onFallbackManual,
}: FaceCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<CameraStatus>("IDLE");
  const [statusMessage, setStatusMessage] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [employeeCode, setEmployeeCode] = useState("");
  const [verifySummary, setVerifySummary] = useState<{
    employeeName: string;
    actionTaken?: string;
    status?: string;
    timestamp?: string;
  } | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setStatus("IDLE");
      setStatusMessage("");
      setConsentChecked(false);
      setVerifySummary(null);
    }
    return () => stopCamera();
  }, [open, stopCamera]);

  async function startCamera() {
    if (mode === "ENROLL" && !consentChecked) {
      setStatusMessage("Please confirm explicit employee consent first.");
      return;
    }
    if (mode === "KIOSK_VERIFY" && !employeeCode.trim()) {
      setStatusMessage("Enter your Employee ID before starting camera verification.");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setStatus("UNAVAILABLE");
      setStatusMessage(
        "Camera access is unavailable in this browser or requires HTTPS / localhost. Use authorized manual attendance instead."
      );
      return;
    }

    setStatus("STARTING");
    setStatusMessage("Initializing camera and local face detector...");
    setVerifySummary(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus("READY");
      setStatusMessage("Center your face inside the oval guide and click Capture.");
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setStatus("PERMISSION_DENIED");
        setStatusMessage(
          "Camera permission was denied. Enable camera access in browser settings or use manual attendance."
        );
      } else {
        setStatus("UNAVAILABLE");
        setStatusMessage(
          "No working camera was detected on this device. Use manual attendance instead."
        );
      }
    }
  }

  async function handleCapture() {
    if (!videoRef.current) return;
    setStatus("PROCESSING");
    setStatusMessage("Processing face locally on this device...");

    try {
      const extracted = await extractLocalFaceDescriptor(videoRef.current);
      if (!extracted.vector || extracted.vector.length < 64) {
        setStatus("FAILED");
        setStatusMessage("Could not extract a clear single face sample.");
        return;
      }

      if (mode === "ENROLL" && onEnrollCaptured) {
        await onEnrollCaptured(extracted.vector);
        stopCamera();
        setStatus("SUCCESS");
        setStatusMessage(
          `Encrypted face template saved for ${employeeName || "employee"}. Raw camera frame was discarded immediately.`
        );
      } else if (mode === "KIOSK_VERIFY" && onKioskVerify) {
        const res = await onKioskVerify(employeeCode.trim(), extracted.vector);
        if (res.matched) {
          stopCamera();
          setStatus("SUCCESS");
          setVerifySummary({
            employeeName: res.employeeName || employeeCode,
            actionTaken: res.actionTaken,
            status: res.status,
            timestamp: res.timestamp,
          });
          setStatusMessage("Verification succeeded and attendance was recorded.");
        } else {
          setStatus("FAILED");
          setStatusMessage(
            res.message ||
              "Face verification failed. Retry in even lighting or use manual attendance."
          );
        }
      }
    } catch (err) {
      setStatus("FAILED");
      setStatusMessage(
        err instanceof Error ? err.message : "Face verification failed."
      );
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === "ENROLL"
          ? `Enroll Face Verification${employeeName ? ` — ${employeeName}` : ""}`
          : "Attendance Kiosk — Camera Verification"
      }
      description={
        mode === "ENROLL"
          ? "Local on-device processing. Encrypted template only; no external AI APIs."
          : "Claimed-identity 1:1 check-in / check-out using your Employee ID."
      }
      size="lg"
    >
      <div className="space-y-4">
        {/* Privacy & Limitations Notice */}
        <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 p-3 text-xs text-[var(--text-secondary)] space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--brand-text)]" />
            On-Device Privacy & Biometric Disclosure
          </div>
          <p>
            Face descriptors are computed locally in your browser and stored encrypted
            with AES-256-GCM. Raw camera frames are never saved or sent to external AI
            services. Basic camera matching is assistive and does not guarantee
            anti-spoof liveness protection; authorized manual attendance is always
            available.
          </p>
        </div>

        {/* Consent (Enroll Mode) */}
        {mode === "ENROLL" && (
          <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span className="text-[var(--text-primary)]">
              <strong>Explicit Consent Confirmed:</strong> The employee has been
              informed of local biometric processing, encrypted storage, and their
              right to remove enrollment at any time and use manual attendance.
            </span>
          </label>
        )}

        {/* Employee ID Input (Kiosk Mode) */}
        {mode === "KIOSK_VERIFY" && (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Employee ID (e.g. EMP-001)
            </label>
            <Input
              placeholder="Enter your Employee ID..."
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              disabled={status === "PROCESSING"}
            />
          </div>
        )}

        {/* Camera Preview Viewport */}
        <div className="relative aspect-[4/3] w-full max-w-[460px] mx-auto rounded-2xl overflow-hidden bg-slate-950 border border-[var(--border-default)] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover scale-x-[-1] ${
              status === "READY" || status === "PROCESSING" || status === "FAILED"
                ? "block"
                : "hidden"
            }`}
          />

          {/* Face Positioning Guide Oval */}
          {(status === "READY" || status === "PROCESSING" || status === "FAILED") && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-56 w-44 rounded-[50%] border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          )}

          {status === "IDLE" && (
            <div className="text-center p-6 text-slate-300 space-y-2">
              <Camera className="h-10 w-10 mx-auto text-emerald-400 opacity-85" />
              <p className="text-sm font-semibold">Camera is paused</p>
              <p className="text-xs text-slate-400">
                Click Start Camera below when ready to capture a face sample.
              </p>
            </div>
          )}

          {status === "STARTING" && (
            <div className="text-center p-6 text-slate-200 space-y-2">
              <Loader2 className="h-8 w-8 mx-auto animate-spin text-emerald-400" />
              <p className="text-xs font-medium">{statusMessage}</p>
            </div>
          )}

          {status === "PROCESSING" && (
            <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center text-white gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
              <p className="text-xs font-semibold">{statusMessage}</p>
            </div>
          )}

          {(status === "PERMISSION_DENIED" || status === "UNAVAILABLE") && (
            <div className="text-center p-6 text-amber-200 space-y-2 max-w-xs">
              <ShieldAlert className="h-10 w-10 mx-auto text-amber-400" />
              <p className="text-sm font-bold">
                {status === "PERMISSION_DENIED"
                  ? "Camera Permission Denied"
                  : "Camera Unavailable"}
              </p>
              <p className="text-xs text-slate-300">{statusMessage}</p>
            </div>
          )}

          {status === "SUCCESS" && (
            <div className="text-center p-6 text-emerald-200 space-y-2 max-w-sm">
              <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-400" />
              <p className="text-base font-bold text-white">
                {verifySummary
                  ? `${verifySummary.employeeName} — ${
                      verifySummary.actionTaken === "CHECK_OUT"
                        ? "Checked Out"
                        : "Checked In"
                    }`
                  : "Enrollment Saved"}
              </p>
              <p className="text-xs text-slate-300">{statusMessage}</p>
              {verifySummary?.timestamp && (
                <p className="text-[11px] font-mono text-emerald-300">
                  {new Date(verifySummary.timestamp).toLocaleString()}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Inline Status Banner */}
        {statusMessage && status !== "SUCCESS" && (
          <div
            className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
              status === "FAILED" ||
              status === "PERMISSION_DENIED" ||
              status === "UNAVAILABLE"
                ? "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {status === "FAILED" ? (
              <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : status === "PERMISSION_DENIED" || status === "UNAVAILABLE" ? (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : null}
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            {onFallbackManual && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  stopCamera();
                  onClose();
                  onFallbackManual();
                }}
              >
                Use Manual Attendance
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>

            {(status === "IDLE" ||
              status === "PERMISSION_DENIED" ||
              status === "UNAVAILABLE") && (
              <Button type="button" onClick={startCamera}>
                <Camera className="h-4 w-4" />
                Start Camera
              </Button>
            )}

            {status === "READY" && (
              <Button type="button" onClick={handleCapture}>
                <Camera className="h-4 w-4" />
                {mode === "ENROLL" ? "Capture & Save Template" : "Verify & Punch"}
              </Button>
            )}

            {status === "FAILED" && (
              <Button type="button" onClick={handleCapture}>
                <RefreshCw className="h-4 w-4" />
                Retry Capture
              </Button>
            )}

            {status === "SUCCESS" && mode === "KIOSK_VERIFY" && (
              <Button
                type="button"
                onClick={() => {
                  setEmployeeCode("");
                  setStatus("IDLE");
                  setStatusMessage("");
                  setVerifySummary(null);
                }}
              >
                Next Employee
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
