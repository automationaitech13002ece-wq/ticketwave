import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface UpiQrCodeProps {
  value: string;
  label: string;
  sizeClass?: string;
}

export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  value,
  label,
  sizeClass = 'w-44 h-44',
}) => {
  const { size, cells } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const moduleCount = qr.modules.size;
    const filled: { r: number; c: number }[] = [];
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (qr.modules.get(r, c)) {
          filled.push({ r, c });
        }
      }
    }
    return { size: moduleCount, cells: filled };
  }, [value]);

  return (
    <div className="p-3 rounded-lg bg-white border border-line inline-block">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={sizeClass}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <rect width={size} height={size} fill="#FFFFFF" />
        {cells.map(({ r, c }) => (
          <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#060606" />
        ))}
      </svg>
    </div>
  );
};
