// Rule 19: the Mock / Real toggle. Real is disabled until the server reports realAvailable (the optional Privilege gateway card needs HMG_GW_* configured); then it switches through POST /api/mode.
const NO_REAL = "Real needs the Privilege gateway settings (HMG_GW_*) configured. Mock keeps working.";
const HOSTED = "The hosted build is Mock only.";

export default function ModeToggle({ info, onSelect }) {
  const loading = !info;
  const source = info?.source;
  const hosted = info?.hosted === true;
  const realOff = loading || hosted || info?.realAvailable !== true;
  const pick = (next) => { if (next !== source) onSelect?.(next); };
  return (
    <div className="mode-toggle" role="group" aria-label="Mode" data-testid="mode">
      <button type="button" aria-pressed={source === "mock"} disabled={loading} onClick={() => pick("mock")} data-testid="mode-mock">Mock</button>
      <button type="button" aria-pressed={source === "real"} disabled={realOff} title={hosted ? HOSTED : realOff && !loading ? NO_REAL : undefined} onClick={() => pick("real")} data-testid="mode-real">Real</button>
    </div>
  );
}
