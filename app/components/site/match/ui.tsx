/** Class strings and small parts shared by the match steps and the report. */

const pill = 'inline-flex min-h-[52px] items-center justify-center rounded-full px-6 text-center font-semibold transition-colors'
export const primary = `${pill} bg-forest text-paper hover:bg-pine disabled:cursor-not-allowed disabled:bg-rule disabled:text-muted`
export const primaryOnStage = `${pill} bg-sun text-ink hover:bg-marker`
export const ghost = `${pill} border border-muted/50 bg-white font-medium hover:border-ink`
export const textLink = 'inline-flex min-h-11 items-center text-[15px] font-medium text-forest underline decoration-current/40 underline-offset-[3px] hover:decoration-current'
export const stageLink = 'inline-flex min-h-11 items-center text-[15px] font-medium underline decoration-current/50 underline-offset-[3px] hover:decoration-current'
export const field =
  'w-full rounded-[10px] border border-muted/60 bg-white px-3.5 text-base text-ink transition-colors placeholder:text-muted/80 focus:border-forest'
export const choice =
  'grid min-h-[58px] w-full content-center rounded-[10px] border border-rule bg-white px-3.5 py-2 text-left transition-colors hover:border-forest hover:bg-forest/5'

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`grid content-start gap-3.5 rounded-2xl bg-paper p-[18px] text-ink sm:p-[26px] ${className}`}>{children}</div>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {hint && <span className="font-mono text-xs font-normal text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

/** Something to fix before going on. Always mounted, so a new message is announced. */
export function Note({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-[10px] bg-marker px-3.5 py-2.5 text-[15px] empty:hidden">
      {children}
    </div>
  )
}
