import type { ReactNode } from "react";

export type DataTableHeader = { key: string; label: string; numeric?: boolean };

// The plain stats table used by the Results, Games and Rounds views. A row's optional `__key` is its React key.
export function DataTable({
  headers,
  rows,
  caption,
}: {
  headers: DataTableHeader[];
  rows: Array<Record<string, ReactNode> & { __key?: string }>;
  // Screen-reader name, for a table whose visible title is the view header.
  caption?: string;
}) {
  return (
    <div className="sbDataTableWrap">
      <table className="sbDataTable">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h.key} className={h.numeric ? "sbNum" : undefined}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.__key ?? idx}>
              {headers.map((h) => (
                <td key={h.key} className={h.numeric ? "sbNum" : undefined}>
                  {row[h.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
