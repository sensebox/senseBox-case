import React from "react";
import { Box, Download } from "lucide-react";
import { t } from "./i18n";

/** Large download button with an icon, a title and a file description. */
export default function DownloadCard({ title, detail, onClick, disabled, icon: Icon = Box }) {
  return (
    <button type="button" className="download-card" disabled={disabled} onClick={onClick}>
      <span className="export-icon">
        <Icon size={20} />
      </span>
      <span className="download-text">
        <strong>{title}</strong>
        <span>{detail}</span>
      </span>
      <Download size={18} />
    </button>
  );
}

/** Translate a part name unless the user typed it (level plates). */
export const partName = (id, name) => (id.startsWith("level-") ? name : t(name));
