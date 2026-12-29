export function downloadPdf(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write("<title>RepoSage Documentation</title><style>body{font-family:Arial;line-height:1.5;color:#000}pre{white-space:pre-wrap;border:1px solid #ccc;padding:8px}</style>");
  doc.write(el.innerHTML);
  doc.close();
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 60000);
}