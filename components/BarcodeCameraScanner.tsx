import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera, CameraOff, RefreshCw, X } from 'lucide-react';

interface BarcodeCameraScannerProps {
  onDetected: (code: string) => boolean;
  onClose: () => void;
}

const BarcodeCameraScanner: React.FC<BarcodeCameraScannerProps> = ({ onDetected, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  const [attempt, setAttempt] = useState(0);
  const [scannedCode, setScannedCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(true);

  onDetectedRef.current = onDetected;

  useEffect(() => {
    let cancelled = false;
    let handled = false;
    const reader = new BrowserMultiFormatReader();
    setStarting(true);
    setCameraError('');
    setScannedCode('');

    const video = videoRef.current;
    if (!video) return;

    reader.decodeFromVideoDevice(undefined, video, (result, _error, controls) => {
      controlsRef.current = controls;
      if (!cancelled) setStarting(false);
      if (!result || cancelled || handled) return;
      handled = true;
      const code = result.getText().trim();
      controls.stop();
      setScannedCode(code);
      const found = onDetectedRef.current(code);
      if (!found) setCameraError('Ese código se leyó, pero todavía no está asociado a un producto del inventario.');
    }).then(controls => {
      if (cancelled) controls.stop();
      else controlsRef.current = controls;
    }).catch(error => {
      if (cancelled) return;
      const message = error instanceof Error ? error.message : '';
      if (/permission|denied|notallowed/i.test(message)) {
        setCameraError('No se concedió permiso para usar la cámara. Permití el acceso en el navegador y volvé a intentar.');
      } else if (/notfound|device|camera/i.test(message)) {
        setCameraError('No se encontró una cámara disponible en este dispositivo.');
      } else {
        setCameraError('No se pudo iniciar la cámara. Revisá el permiso del navegador y que la página esté abierta con HTTPS.');
      }
      setStarting(false);
    });

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [attempt]);

  const retry = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setScannedCode('');
    setCameraError('');
    setStarting(true);
    setAttempt(value => value + 1);
  };

  return (
    <div className="fixed inset-0 z-[130] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="camera-scanner-title">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-700"><Camera size={20} /></div>
            <div>
              <h2 id="camera-scanner-title" className="font-black text-slate-900">Escanear código</h2>
              <p className="text-xs text-slate-500">Apuntá la cámara al código de barras del producto</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar escáner"><X size={20} /></button>
        </div>

        <div className="space-y-4 p-5">
          <div className="relative overflow-hidden rounded-2xl bg-slate-950">
            <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_999px_rgba(2,6,23,0.22)]" />
            {starting && !cameraError && <div className="absolute inset-0 grid place-items-center bg-slate-950/70 text-sm font-semibold text-white"><span className="inline-flex items-center gap-2"><Camera size={18} /> Iniciando cámara…</span></div>}
            {cameraError && !scannedCode && <div className="absolute inset-0 grid place-items-center bg-slate-950/80 p-6 text-center text-sm font-semibold text-white"><span className="inline-flex flex-col items-center gap-3"><CameraOff size={28} />{cameraError}</span></div>}
          </div>
          <p className="text-xs leading-relaxed text-slate-500">La cámara solo se usa mientras este escáner está abierto. Al cerrar, se detiene. El código debe estar cargado previamente en Inventario para agregar el producto.</p>
          {scannedCode && (
            <div className={`rounded-xl border p-3 text-sm ${cameraError ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              <span className="font-bold">Código leído:</span> {scannedCode}
              {cameraError && <p className="mt-1 text-xs">{cameraError}</p>}
            </div>
          )}
          {cameraError && (
            <button type="button" onClick={retry} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700">
              <RefreshCw size={16} /> Intentar de nuevo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default BarcodeCameraScanner;
