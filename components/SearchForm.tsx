"use client";

interface FormValues {
  minutesAvailable: number;
  intent: string;
  energyLevel: string;
  maxDistanceKm: number;
}

interface SearchFormProps {
  values: FormValues;
  onChange: (key: string, value: string | number) => void;
  onSubmit: () => void;
  loading: boolean;
  useGooglePlaces: boolean;
  onToggleGoogle: (v: boolean) => void;
}

export function SearchForm({ values, onChange, onSubmit, loading, useGooglePlaces, onToggleGoogle }: SearchFormProps) {
  return (
    <form
      className="p-4 border-b border-gray-100 bg-gray-50/60"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <label className="flex flex-col gap-1">
          <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Time (minutes)</span>
          <input
            type="number"
            min={5}
            max={600}
            value={values.minutesAvailable}
            onChange={(e) => onChange("minutesAvailable", Number(e.target.value))}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
          />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Intent</span>
          <textarea
            value={values.intent}
            onChange={(e) => onChange("intent", e.target.value)}
            rows={2}
            placeholder="e.g. Quiet study spot with coffee nearby, quick lunch, laptop-friendly café…"
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow resize-y min-h-[2.75rem]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Energy</span>
          <select
            value={values.energyLevel}
            onChange={(e) => onChange("energyLevel", e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
          >
            <option value="low">Low — need calm</option>
            <option value="medium">Medium</option>
            <option value="high">High — okay with buzz</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Max distance (km)</span>
          <input
            type="number"
            min={0.5}
            max={50}
            step={0.5}
            value={values.maxDistanceKm}
            onChange={(e) => onChange("maxDistanceKm", Number(e.target.value))}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 mt-4">
        <label className="flex items-center gap-2 text-[0.8rem] text-gray-500 cursor-pointer select-none font-medium">
          <input
            type="checkbox"
            checked={useGooglePlaces}
            onChange={(e) => onToggleGoogle(e.target.checked)}
            className="accent-rose-500"
          />
          Use Google Places (needs server API key)
        </label>
        <button
          type="submit"
          disabled={loading}
          className="ml-auto rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/30 hover:shadow-xl hover:shadow-rose-500/40 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all cursor-pointer"
        >
          {loading ? "Finding…" : "Where should I go?"}
        </button>
      </div>
    </form>
  );
}
