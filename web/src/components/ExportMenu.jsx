import { useState } from "react";
import {
  downloadAllAreasCsv,
  downloadHtmlReport,
  downloadPlainTextReport,
  downloadPlanJson,
  downloadTraceJson,
} from "../utils/export";
import { Button } from "./ui.jsx";

export default function ExportMenu({ data }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="export-dropdown">
      <Button
        size="sm"
        variant="primary"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Download Data ▾
      </Button>

      {open && (
        <div className="glass-card export-popover" role="menu">
          <a
            href="/api/export"
            download="plan_and_trace.md"
            className="export-item"
            onClick={() => setOpen(false)}
          >
            Markdown (plan_and_trace.md)
          </a>
          <button
            type="button"
            className="export-item"
            onClick={() => {
              downloadPlanJson(data);
              setOpen(false);
            }}
          >
            Full State JSON (.json)
          </button>
          <button
            type="button"
            className="export-item"
            disabled={!data?.plan}
            onClick={() => {
              downloadAllAreasCsv(data?.plan);
              setOpen(false);
            }}
          >
            All Areas Spreadsheet (.csv)
          </button>
          <button
            type="button"
            className="export-item"
            onClick={() => {
              downloadTraceJson(data);
              setOpen(false);
            }}
          >
            Trace & Token Audit (.json)
          </button>
          <button
            type="button"
            className="export-item"
            onClick={() => {
              downloadPlainTextReport(data);
              setOpen(false);
            }}
          >
            Plain Text Summary (.txt)
          </button>
          <button
            type="button"
            className="export-item"
            onClick={() => {
              downloadHtmlReport(data);
              setOpen(false);
            }}
          >
            Printable HTML Report (.html)
          </button>
        </div>
      )}
    </div>
  );
}
