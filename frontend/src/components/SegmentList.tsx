import { SHELTER_COLORS, SHELTER_LABELS } from "../api";

interface SegmentListProps {
  title: string;
  segments: Array<{
    length_m: number;
    shelter_class: string;
    shelter_source: string;
    shelter_confidence: string;
  }>;
}

function confidenceBadge(confidence: string) {
  const tone =
    confidence === "verified" ? "text-green-700 bg-green-100 border-green-200" :
    confidence === "inferred" ? "text-amber-700 bg-amber-100 border-amber-200" :
    "text-gray-600 bg-gray-100 border-gray-200";
  return (
    <span className={`text-[10px] uppercase tracking-wider font-bold border rounded px-1.5 py-0.5 ${tone}`}>
      {confidence}
    </span>
  );
}

export function SegmentList({ title, segments }: SegmentListProps) {
  const totalM = segments.reduce((sum, s) => sum + s.length_m, 0);
  return (
    <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h3 className="font-semibold mb-3">{title}</h3>
      <div className="overflow-x-auto border-b border-gray-100 pb-2 mb-3">
        <table className="text-sm min-w-full">
          <thead>
            <tr className="text-left text-gray-500">
              <th className="pb-1">Segment</th>
              <th className="pb-1 w-24 text-right">Length</th>
              <th className="pb-1 w-40 pl-8">Shelter class</th>
              <th className="pb-1 w-32">Source</th>
              <th className="pb-1 w-24">Confidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {segments.map((seg, i) => (
              <tr key={i}>
                <td className="py-2">{i + 1}</td>
                <td className="py-2 text-right font-mono">{seg.length_m.toFixed(0)} m</td>
                <td className="py-2 pl-8">
                  <span
                    className="inline-block w-3 h-3 rounded-full mr-2"
                    style={{ backgroundColor: SHELTER_COLORS[seg.shelter_class] }}
                  />
                  {SHELTER_LABELS[seg.shelter_class]}
                </td>
                <td className="py-2 text-gray-600">{seg.shelter_source}</td>
                <td className="py-2">{confidenceBadge(seg.shelter_confidence)}</td>
              </tr>
            ))}
            <tr className="py-2 font-semibold border-t border-gray-100 bg-gray-50">
              <td>Total</td>
              <td className="text-right font-mono">{totalM.toFixed(0)} m</td>
              <td colSpan={3}></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
