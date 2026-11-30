// The static queue preview card from Cura's landing page ("OPD queue" capability tab). No state, no motion.
import { Clock } from 'lucide-react';

export function QueuePreview() {
  return (
    <div className="opdq dark-band space-y-3 rounded-[16px] bg-night p-5 text-mist">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="rounded-[14px] border border-leaf-400/40 bg-night-2 p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-leaf-400">In consultation</div>
          <div className="mono mt-1 text-[28px] font-semibold leading-none">014</div>
          <div className="mt-2 font-display text-[20px]">Rajesh Kumar</div>
          <div className="text-[12.5px] text-mist-2">48 · M · Penicillin allergy</div>
        </div>
        <div className="rounded-[14px] border border-voice-bright/60 bg-night-2 p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-voice-bright">Calling next</div>
          <div className="mono mt-1 text-[24px] font-semibold leading-none">015</div>
          <div className="mt-2 font-semibold">Sunita Devi</div>
          <div className="flex items-center gap-1 text-[12.5px] text-mist-2"><Clock className="size-3" aria-hidden="true" />waited 51 min</div>
        </div>
      </div>
      <div className="flex gap-2 overflow-hidden">{['016', '017', '018', '019'].map((t) => <span key={t} className="mono rounded-lg border border-night-3 bg-night-2 px-3 py-2 text-[13px] text-mist-2">{t}</span>)}</div>
      <div className="rounded-[12px] border border-night-3 px-3 py-2 text-[13px] text-mist">“Token 015 — Sunita Devi, please proceed to the consultation room.” <span className="text-mist-2">· simulated hall display and speaker</span></div>
    </div>
  );
}
