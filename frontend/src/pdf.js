import { marked } from "marked";
import DOMPurify from "dompurify";

export function downloadPdf(markdown, title = "RepoSage Documentation") {  
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write("<title>RepoSage Documentation</title><style>body{font-family:Arial;line-height:1.5;color:#000}h1,h2{border-bottom:1px solid #ccc}code{font-family:Consolas,monospace}pre{white-space:pre-wrap;border:1px solid #ccc;padding:8px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style>");
  doc.write(DOMPurify.sanitize(marked.parse(markdown)));
  doc.close();
  doc.title = title;
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 60000);
}