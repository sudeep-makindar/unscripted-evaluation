import qrcode from 'qrcode-generator';

/** A QR code as one crisp SVG, with the quiet border scanners need. */
export default function Qr({ value, label }: { value: string; label: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4},${y + 4}h1v1h-1z`;
  return (
    <svg className="qr" viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label={`QR code for ${label}`} shapeRendering="crispEdges">
      <path fill="#fff" d={`M0,0h${n + 8}v${n + 8}h-${n + 8}z`} /><path fill="#111110" d={d} />
    </svg>
  );
}
