interface RouteCardProps {
  name: string;
  route: {
    total_time_min: number;
    equivalent_exposed_min: number;
    unclassified_time_min: number;
    exposure_index: number;
    explanation?: string;
  };
}

const BADGE: Record<string, string> = {
  fastest: "Fastest",
  balanced: "Balanced",
  lower_exposure: "Lower exposure",
};

export function RouteCard({ name, route }: RouteCardProps) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          {BADGE[name]}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <div className="text-gray-500 text-xs uppercase tracking-wider">Total time</div>
          <div className="font-semibold">{route.total_time_min} min</div>
        </div>
        <div>
          <div className="text-gray-500 text-xs uppercase tracking-wider">Equivalent exposed</div>
          <div className="font-semibold text-red-600">{route.equivalent_exposed_min} min</div>
        </div>
        <div>
          <div className="text-gray-500 text-xs uppercase tracking-wider">Exposure index</div>
          <div className="font-semibold text-red-600">{route.exposure_index}</div>
        </div>
      </div>
      {route.explanation && (
        <div className="mt-3 text-sm text-gray-700 bg-gray-50 rounded p-3 border border-gray-100">
          {route.explanation}
        </div>
      )}
      {route.unclassified_time_min > 0 && (
        <div className="mt-3 flex items-center gap-2 text-xs text-amber-600 bg-amber-50 rounded px-2 py-1 border border-amber-100">
          <span role="img" aria-label="unclassified">⚠️</span>
          {route.unclassified_time_min.toFixed(1)} min of route unclassified · shelter unknown
        </div>
      )}
    </section>
  );
}
